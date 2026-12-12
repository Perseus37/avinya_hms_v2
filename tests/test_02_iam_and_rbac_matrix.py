import jwt
import pytest
from pydantic import ValidationError
from backend.core.config import settings
from backend.domains.identity.schemas import AuthMeResponse, UserCreate


def test_01_login_mints_tenant_scoped_jwt(client, multi_tenant_env):
    """Scenario 1: Valid login returns a JWT containing sub, tenant_slug, and branch_code."""
    res = client.post(
        "/v1/api/auth/login",
        headers={"X-Hospital-Subdomain": "apollo"},
        json={"email": "admin@apollo.com", "password": "AdminPassword123!"},
    )
    assert res.status_code == 200
    token = res.json()["access_token"]
    claims = jwt.decode(
        token,
        multi_tenant_env["tenant_keys"]["apollo"]["jwt"],
        algorithms=[settings.ALGORITHM],
    )
    assert claims["tenant_slug"] == "apollo"
    assert claims["branch_code"] == "APOLLO-HYD-01"


def test_02_cross_tenant_token_replay_is_blocked(client, apollo_admin_headers):
    """Scenario 2: A valid token from 'apollo' is rejected with 401 when replayed against 'default' or 'sunrise'."""
    replay_on_default = {
        "Authorization": apollo_admin_headers["Authorization"],
        "X-Hospital-Subdomain": "default",
    }
    assert client.get("/v1/api/auth/me", headers=replay_on_default).status_code == 401

    replay_on_sunrise = {
        "Authorization": apollo_admin_headers["Authorization"],
        "X-Hospital-Subdomain": "sunrise",
    }
    assert client.get("/v1/api/auth/me", headers=replay_on_sunrise).status_code == 401


def test_03_brute_force_account_lockout(client):
    """Scenario 3: 5 consecutive wrong passwords lock the user; 6th attempt with right password fails (401)."""
    for _ in range(5):
        fail_res = client.post(
            "/v1/api/auth/login",
            headers={"X-Hospital-Subdomain": "default"},
            json={"email": "doctor@default.com", "password": "WrongPassword!"},
        )
        assert fail_res.status_code == 401

    locked_res = client.post(
        "/v1/api/auth/login",
        headers={"X-Hospital-Subdomain": "default"},
        json={"email": "doctor@default.com", "password": "StaffPass123!"},
    )
    assert locked_res.status_code == 401
    assert locked_res.json()["message"] == "Invalid credentials"


def test_04_admin_account_unlock_resets_attempts(client, superuser_headers):
    """Scenario 4: Admin unlocking a LOCKED account resets failed_login_attempts and restores login."""
    for _ in range(5):
        client.post(
            "/v1/api/auth/login",
            headers={"X-Hospital-Subdomain": "default"},
            json={"email": "doctor@default.com", "password": "WrongPassword!"},
        )

    users_res = client.get("/v1/api/auth/users", headers=superuser_headers)
    doc_user = next(u for u in users_res.json()["items"] if u["email"] == "doctor@default.com")

    unlock_res = client.patch(
        f"/v1/api/auth/users/{doc_user['id']}/status?new_status=ACTIVE",
        headers=superuser_headers,
    )
    assert unlock_res.status_code == 200

    success_res = client.post(
        "/v1/api/auth/login",
        headers={"X-Hospital-Subdomain": "default"},
        json={"email": "doctor@default.com", "password": "StaffPass123!"},
    )
    assert success_res.status_code == 200


def test_suspending_user_revokes_sessions_permanently_across_reactivation(
    client, billing_headers, superuser_headers, multi_tenant_env
):
    from sqlalchemy.orm import Session

    from backend.domains.identity.models import AuthSession, User

    assert client.get("/v1/api/auth/me", headers=billing_headers).status_code == 200
    engine = multi_tenant_env["tenant_engines"]["hms_default"]
    with Session(engine) as db:
        user = db.query(User).filter_by(email="billing@default.com").one()
        user_id = user.id

    suspended = client.patch(
        f"/v1/api/auth/users/{user_id}/status?new_status=SUSPENDED",
        headers=superuser_headers,
    )
    assert suspended.status_code == 200, suspended.text
    assert client.get("/v1/api/auth/me", headers=billing_headers).status_code == 401

    reactivated = client.patch(
        f"/v1/api/auth/users/{user_id}/status?new_status=ACTIVE",
        headers=superuser_headers,
    )
    assert reactivated.status_code == 200, reactivated.text
    assert client.get("/v1/api/auth/me", headers=billing_headers).status_code == 401

    with Session(engine) as db:
        sessions = db.query(AuthSession).filter_by(user_id=user_id).all()
        assert sessions
        assert all(session.revoked_at is not None for session in sessions)


def test_password_lockout_expires_and_uses_hospital_policy(client, multi_tenant_env):
    from datetime import datetime, timedelta, timezone
    from sqlalchemy.orm import Session
    from backend.domains.identity.models import User, UserStatusEnum

    engine = multi_tenant_env["tenant_engines"]["hms_default"]
    with Session(engine) as db:
        user = db.query(User).filter_by(email="doctor@default.com").one()
        user.status = UserStatusEnum.LOCKED
        user.failed_login_attempts = 5
        user.locked_until = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.commit()

    response = client.post(
        "/v1/api/auth/login",
        headers={"X-Hospital-Subdomain": "default"},
        json={"email": "doctor@default.com", "password": "StaffPass123!"},
    )
    assert response.status_code == 200, response.text


def test_password_lockout_revokes_sessions_after_expiry(
    client, doctor_headers, multi_tenant_env
):
    from datetime import datetime, timedelta, timezone
    from sqlalchemy.orm import Session
    from backend.domains.identity.models import AuthSession, User, UserStatusEnum
    from backend.domains.policies.models import HospitalPolicySetting

    assert client.get("/v1/api/auth/me", headers=doctor_headers).status_code == 200
    engine = multi_tenant_env["tenant_engines"]["hms_default"]
    with Session(engine) as db:
        user = db.query(User).filter_by(email="doctor@default.com").one()
        original_session_ids = {
            session.token_id
            for session in db.query(AuthSession).filter_by(user_id=user.id).all()
        }
        policy = db.query(HospitalPolicySetting).first()
        if policy is None:
            policy = HospitalPolicySetting()
            db.add(policy)
        policy.max_failed_login_attempts = 1
        db.commit()

    failed_login = client.post(
        "/v1/api/auth/login",
        headers={"X-Hospital-Subdomain": "default"},
        json={"email": "doctor@default.com", "password": "WrongPassword!"},
    )
    assert failed_login.status_code == 401

    with Session(engine) as db:
        user = db.query(User).filter_by(email="doctor@default.com").one()
        assert user.status == UserStatusEnum.LOCKED
        user.locked_until = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.commit()

    successful_login = client.post(
        "/v1/api/auth/login",
        headers={"X-Hospital-Subdomain": "default"},
        json={"email": "doctor@default.com", "password": "StaffPass123!"},
    )
    assert successful_login.status_code == 200, successful_login.text
    assert client.get("/v1/api/auth/me", headers=doctor_headers).status_code == 401

    with Session(engine) as db:
        user = db.query(User).filter_by(email="doctor@default.com").one()
        sessions = db.query(AuthSession).filter_by(user_id=user.id).all()
        sessions_by_id = {session.token_id: session for session in sessions}
        assert user.status == UserStatusEnum.ACTIVE
        assert sessions
        assert original_session_ids
        assert all(
            sessions_by_id[token_id].revoked_at is not None
            for token_id in original_session_ids
        )


def test_password_lock_threshold_uses_hospital_policy(client, multi_tenant_env):
    from sqlalchemy.orm import Session
    from backend.domains.policies.models import HospitalPolicySetting
    from backend.domains.identity.models import User, UserStatusEnum

    engine = multi_tenant_env["tenant_engines"]["hms_default"]
    with Session(engine) as db:
        policy = db.query(HospitalPolicySetting).first()
        if policy is None:
            policy = HospitalPolicySetting()
            db.add(policy)
        policy.max_failed_login_attempts = 3
        db.commit()

    for _ in range(3):
        response = client.post(
            "/v1/api/auth/login",
            headers={"X-Hospital-Subdomain": "default"},
            json={"email": "doctor@default.com", "password": "WrongPassword!"},
        )
        assert response.status_code == 401

    with Session(engine) as db:
        user = db.query(User).filter_by(email="doctor@default.com").one()
        assert user.status == UserStatusEnum.LOCKED
        assert user.locked_until is not None


def test_maintenance_mode_allows_login(client, multi_tenant_env):
    from backend.control_plane.models import TenantRegistry

    factory = multi_tenant_env["control_session_factory"]
    with factory() as db:
        tenant = db.query(TenantRegistry).filter_by(subdomain_slug="default").one()
        tenant.maintenance_mode = True
        db.commit()

    response = client.post(
        "/v1/api/auth/login",
        headers={"X-Hospital-Subdomain": "default"},
        json={"email": "admin@default.com", "password": "AdminPassword123!"},
    )
    assert response.status_code == 200, response.text


def test_user_creation_requires_long_password():
    with pytest.raises(ValidationError):
        UserCreate(
            login_id="short-password",
            email="short-password@example.com",
            password="Short123!",
            full_name="Short Password",
            role_ids=[1],
        )

    with pytest.raises(ValidationError, match="three character classes"):
        UserCreate(
            login_id="weak-password",
            email="weak-password@example.com",
            password="onlylowercase",
            full_name="Weak Password",
            role_ids=[1],
        )


def test_05_read_only_auditor_allowed_on_gets_blocked_on_writes(client, auditor_headers):
    """Scenario 5: ROLE_AUDITOR_READONLY succeeds on GET routes and gets 403 on POST/PUT/DELETE."""
    assert client.get("/v1/api/auth/users", headers=auditor_headers).status_code == 200
    assert client.get("/v1/api/patients", headers=auditor_headers).status_code == 200
    assert client.get("/v1/api/ip/wards", headers=auditor_headers).status_code == 200
    assert client.get("/v1/api/billing/invoices", headers=auditor_headers).status_code == 200
    assert client.get("/v1/api/pharmacy/medications", headers=auditor_headers).status_code == 200

    assert client.post(
        "/v1/api/patients",
        headers=auditor_headers,
        json={"full_name": "Blocked Write", "date_of_birth": "1990-01-01T00:00:00Z", "gender": "MALE"},
    ).status_code == 403
    assert client.post(
        "/v1/api/ip/floors",
        headers=auditor_headers,
        json={"floor_number": 99, "name": "Blocked Floor"},
    ).status_code == 403
    assert client.post(
        "/v1/api/billing/invoices",
        headers=auditor_headers,
        json={"patient_id": 1},
    ).status_code == 403


def test_06_permissions_matrix_categorizes_permissions(client, superuser_headers):
    """Scenario 6: permission matrix groups all seeded modules by read/write/destructive."""
    matrix_res = client.get("/v1/api/auth/permissions/matrix", headers=superuser_headers)
    assert matrix_res.status_code == 200
    modules = matrix_res.json()["modules"]
    assert set(modules.keys()) == {
        "ADT", "Ambulance", "Billing", "ClinicalMDM", "CSSD", "Diagnostics",
        "Dietary", "IAM", "Mortuary", "OPD", "Patients", "Pharmacy", "Privacy",
        "WardManagement", "Procurement", "Workforce", "Payroll",
    }
    assert any(p["code"] == "billing:reverse" for p in modules["Billing"]["destructive"])


def test_07_custom_permission_creation_superuser_only(client, superuser_headers, doctor_headers):
    """Scenario 7: Superuser can define custom permissions; non-superuser is blocked with 403."""
    payload = {
        "module": "Radiology",
        "resource": "radiology",
        "action": "signoff",
        "description": "Sign off MRI/CT scans",
    }
    assert client.post("/v1/api/auth/permissions", headers=doctor_headers, json=payload).status_code == 403

    create_perm = client.post("/v1/api/auth/permissions", headers=superuser_headers, json=payload)
    assert create_perm.status_code == 201
    assert create_perm.json()["code"] == "radiology:signoff"


def _create_hr_subadmin_headers(client, superuser_headers):
    """Helper to provision a non-superuser sub-admin holding only iam:read and iam:write."""
    role_res = client.post(
        "/v1/api/auth/roles",
        headers=superuser_headers,
        json={"name": "HR SubAdmin", "description": "Sub-admin with IAM write only"},
    )
    role_id = role_res.json()["id"]
    all_perms = client.get("/v1/api/auth/permissions", headers=superuser_headers).json()
    iam_perm_ids = [p["id"] for p in all_perms if p["code"] in ("iam:read", "iam:write")]
    client.post(f"/v1/api/auth/roles/{role_id}/permissions", headers=superuser_headers, json=iam_perm_ids)

    client.post(
        "/v1/api/auth/users/doctor",
        headers=superuser_headers,
        json={
            "login_id": "HR001",
            "email": "hr@default.com",
            "password": "StaffPass123!",
            "full_name": "HR Sub-Admin",
            "gender": "FEMALE",
            "role_ids": [role_id],
        },
    )
    hr_token = client.post(
        "/v1/api/auth/login",
        headers={"X-Hospital-Subdomain": "default"},
        json={"email": "hr@default.com", "password": "StaffPass123!"},
    ).json()["access_token"]
    return {"Authorization": f"Bearer {hr_token}", "X-Hospital-Subdomain": "default"}, role_id, all_perms


def test_08_privilege_escalation_guard_system_role_assignment(client, superuser_headers):
    """Scenario 8: Non-superuser with iam:write cannot assign a system role (ROLE_ADMIN) to a user."""
    hr_headers, _, _ = _create_hr_subadmin_headers(client, superuser_headers)
    esc_user = client.post(
        "/v1/api/auth/users/doctor",
        headers=hr_headers,
        json={
            "login_id": "HACK001",
            "email": "hack@default.com",
            "password": "StaffPass123!",
            "full_name": "Escalation Attempt",
            "gender": "MALE",
            "role_ids": [1],  # ROLE_ADMIN (is_system_role=True)
        },
    )
    assert esc_user.status_code == 403


def test_09_privilege_escalation_guard_unheld_permission_grant(client, superuser_headers):
    """Scenario 9: Non-superuser with iam:write cannot grant permissions they do not personally hold."""
    hr_headers, role_id, all_perms = _create_hr_subadmin_headers(client, superuser_headers)
    billing_rev_id = next(p["id"] for p in all_perms if p["code"] == "billing:reverse")

    esc_perm = client.post(
        f"/v1/api/auth/roles/{role_id}/permissions",
        headers=hr_headers,
        json=[billing_rev_id],
    )
    assert esc_perm.status_code == 403


def test_non_superuser_cannot_assign_role_with_unheld_permissions(
    client, superuser_headers
):
    hr_headers, _, _ = _create_hr_subadmin_headers(client, superuser_headers)
    elevated_role = client.post(
        "/v1/api/auth/roles",
        headers=superuser_headers,
        json={
            "name": "Sensitive Billing Role",
            "description": "Role with billing privileges",
        },
    )
    assert elevated_role.status_code == 201
    all_permissions = client.get(
        "/v1/api/auth/permissions", headers=superuser_headers
    ).json()
    elevated_permission_ids = [
        permission["id"]
        for permission in all_permissions
        if permission["code"] in {"iam:write", "billing:reverse"}
    ]
    assert client.post(
        f"/v1/api/auth/roles/{elevated_role.json()['id']}/permissions",
        headers=superuser_headers,
        json=elevated_permission_ids,
    ).status_code == 200

    create_attempt = client.post(
        "/v1/api/auth/users/doctor",
        headers=hr_headers,
        json={
            "login_id": "ESCALATE001",
            "email": "escalate@default.com",
            "password": "StaffPass123!",
            "full_name": "Privilege Escalation Attempt",
            "gender": "OTHER",
            "role_ids": [elevated_role.json()["id"]],
        },
    )
    assert create_attempt.status_code == 403

    users = client.get("/v1/api/auth/users", headers=superuser_headers).json()["items"]
    target_user = next(user for user in users if not user["is_superuser"])
    assignment_attempt = client.post(
        f"/v1/api/auth/users/{target_user['id']}/departments",
        headers=hr_headers,
        params={"department_id": 1, "role_id": elevated_role.json()["id"]},
    )
    assert assignment_attempt.status_code == 403


def test_10_system_role_modification_and_deletion_protection(client, superuser_headers):
    """Scenario 10: Protected system roles (is_system_role=True) cannot be modified or deleted."""
    assert client.put("/v1/api/auth/roles/1", headers=superuser_headers, json={"name": "Renamed"}).status_code == 400
    assert client.delete("/v1/api/auth/roles/1", headers=superuser_headers).status_code == 400


def test_11_active_role_deletion_guard_and_unused_role_deletion(client, superuser_headers):
    """Scenario 11: Deleting a role assigned to users returns 409; deleting an unassigned custom role succeeds."""
    _, assigned_role_id, _ = _create_hr_subadmin_headers(client, superuser_headers)
    assert client.delete(f"/v1/api/auth/roles/{assigned_role_id}", headers=superuser_headers).status_code == 409

    # Create an unassigned custom role and verify deletion succeeds
    temp_role = client.post(
        "/v1/api/auth/roles",
        headers=superuser_headers,
        json={"name": "Temp Unassigned Role", "description": "Safe to delete"},
    ).json()
    assert client.delete(f"/v1/api/auth/roles/{temp_role['id']}", headers=superuser_headers).status_code == 200


def test_12_department_crud_lifecycle(client, superuser_headers):
    """Scenario 12: Create, duplicate check (409), list, update, and deactivate a department."""
    create_res = client.post(
        "/v1/api/auth/departments",
        headers=superuser_headers,
        json={"code": "DEPT_NEURO", "name": "Neurology", "ndhm_speciality_code": "IN019"},
    )
    assert create_res.status_code == 201
    dept_id = create_res.json()["id"]

    dup_res = client.post(
        "/v1/api/auth/departments",
        headers=superuser_headers,
        json={"code": "DEPT_NEURO", "name": "Neurology Duplicate"},
    )
    assert dup_res.status_code == 409

    upd_res = client.put(
        f"/v1/api/auth/departments/{dept_id}",
        headers=superuser_headers,
        json={"name": "Neurology & Neurosurgery"},
    )
    assert upd_res.status_code == 200
    assert upd_res.json()["name"] == "Neurology & Neurosurgery"

    del_res = client.delete(f"/v1/api/auth/departments/{dept_id}", headers=superuser_headers)
    assert del_res.status_code == 200

def test_dep_02a_pilot_role_permission_baseline(multi_tenant_env):
    """Approved pilot role templates are least-privilege and include required workflow grants."""
    from sqlalchemy.orm import Session
    from backend.domains.identity.models import Role

    engine = multi_tenant_env["tenant_engines"]["hms_default"]
    with Session(engine) as db:
        roles = {role.code: role for role in db.query(Role).all()}
        assert {
            "ROLE_ADMIN", "ROLE_DOCTOR", "ROLE_RECEPTION", "ROLE_NURSE",
            "ROLE_LAB_TECH", "ROLE_PHARMACIST", "ROLE_BILLING",
            "ROLE_AUDITOR_READONLY",
        }.issubset(roles)

        def codes(role_code):
            return {permission.code for permission in roles[role_code].permissions}

        assert "clinical:read" in codes("ROLE_DOCTOR")
        assert {"nursing:read", "nursing:write"}.issubset(codes("ROLE_NURSE"))
        assert {"patients:read", "patients:register", "opd:read", "opd:write"}.issubset(codes("ROLE_RECEPTION"))
        assert {"patients:read", "diagnostics:read", "diagnostics:write"}.issubset(codes("ROLE_LAB_TECH"))
        assert "diagnostics:verify" not in codes("ROLE_LAB_TECH")
        assert "patients:write" not in codes("ROLE_RECEPTION")
        assert "billing:write" not in codes("ROLE_RECEPTION")
        assert "clinical:write" not in codes("ROLE_RECEPTION")
        assert "insurance:write" not in codes("ROLE_BILLING")
        assert "payroll:read" not in codes("ROLE_AUDITOR_READONLY")
        assert "config:read" in codes("ROLE_AUDITOR_READONLY")


def test_dep_02a_existing_tenant_seed_upgrade_is_additive_and_idempotent(multi_tenant_env):
    """Existing tenant seed adds approved baseline grants without replacing custom role grants."""
    from sqlalchemy.orm import Session
    from backend.core.seed import seed_universal_hospital_data
    from backend.domains.identity.models import Permission, Role

    engine = multi_tenant_env["tenant_engines"]["hms_default"]
    with Session(engine) as db:
        roles = {role.code: role for role in db.query(Role).all()}
        permissions = {permission.code: permission for permission in db.query(Permission).all()}
        for role_code, permission_codes in {
            "ROLE_ADMIN": ["config:read"],
            "ROLE_DOCTOR": ["clinical:read"],
            "ROLE_NURSE": ["nursing:read", "nursing:write"],
            "ROLE_AUDITOR_READONLY": ["config:read"],
        }.items():
            role = roles[role_code]
            for permission_code in permission_codes:
                permission = permissions[permission_code]
                if permission in role.permissions:
                    role.permissions.remove(permission)
        roles["ROLE_DOCTOR"].permissions.append(permissions["system:execute"])
        # Simulate an older tenant that predates the Reception and Lab Tech templates.
        db.delete(roles["ROLE_RECEPTION"])
        db.delete(roles["ROLE_LAB_TECH"])
        db.flush()
        db.commit()

        seed_universal_hospital_data(
            db=db,
            hospital_name="Avinya Default Hospital",
            branch_code="HQ-HYD-01",
            admin_email="admin@default.com",
            admin_password="AdminPassword123!",
        )
        db.expire_all()
        roles = {role.code: role for role in db.query(Role).all()}
        doctor_codes = {permission.code for permission in roles["ROLE_DOCTOR"].permissions}
        assert {"clinical:read", "system:execute"}.issubset(doctor_codes)
        assert {"nursing:read", "nursing:write"}.issubset(
            {permission.code for permission in roles["ROLE_NURSE"].permissions}
        )
        assert "config:read" in {permission.code for permission in roles["ROLE_ADMIN"].permissions}
        assert "config:read" in {permission.code for permission in roles["ROLE_AUDITOR_READONLY"].permissions}
        assert "ROLE_RECEPTION" in roles and "ROLE_LAB_TECH" in roles

        role_count = db.query(Role).count()
        seed_universal_hospital_data(
            db=db,
            hospital_name="Avinya Default Hospital",
            branch_code="HQ-HYD-01",
            admin_email="admin@default.com",
            admin_password="AdminPassword123!",
        )
        assert db.query(Role).count() == role_count

def test_13_auth_me_returns_exact_seeded_role_permissions_and_excludes_break_glass(
    client, superuser_headers, doctor_headers, billing_headers
):
    """DEP-01: /api/auth/me exposes sorted DB-derived top-level permissions matching seeded roles."""
    doctor_me = client.get("/v1/api/auth/me", headers=doctor_headers)
    assert doctor_me.status_code == 200
    doctor_body = doctor_me.json()
    assert doctor_body["is_superuser"] is False
    assert doctor_body["permissions"] == sorted([
        "patients:read", "patients:write",
        "mdm:read", "opd:read", "opd:write",
        "adt:read", "adt:write", "adt:discharge",
        "wards:read", "diagnostics:read", "diagnostics:write",
        "pharmacy:read", "pharmacy:write",
        "break_glass:request", "clinical:read",
    ])
    assert "*" not in doctor_body["permissions"]
    assert all("permissions" not in role for role in doctor_body["roles"])

    billing_me = client.get("/v1/api/auth/me", headers=billing_headers)
    assert billing_me.status_code == 200
    assert billing_me.json()["permissions"] == sorted([
        "patients:read", "billing:read", "billing:write",
        "procurement:approve", "finance:read",
    ])

    roles_res = client.get("/v1/api/auth/roles", headers=superuser_headers)
    assert roles_res.status_code == 200
    admin_role = next(r for r in roles_res.json()["items"] if r["code"] == "ROLE_ADMIN")
    all_perms = client.get("/v1/api/auth/permissions", headers=superuser_headers).json()

    create_non_super_admin = client.post(
        "/v1/api/auth/users/doctor",
        headers=superuser_headers,
        json={
            "login_id": "NONSUPERADMIN01",
            "email": "nonsuperadmin@default.com",
            "password": "StaffPass123!",
            "full_name": "Non-Superuser Admin",
            "gender": "OTHER",
            "role_ids": [admin_role["id"]],
        },
    )
    assert create_non_super_admin.status_code == 201

    login_res = client.post(
        "/v1/api/auth/login",
        headers={"X-Hospital-Subdomain": "default"},
        json={"email": "nonsuperadmin@default.com", "password": "StaffPass123!"},
    )
    assert login_res.status_code == 200
    token = login_res.json()["access_token"]

    non_super_admin_me = client.get(
        "/v1/api/auth/me",
        headers={"Authorization": f"Bearer {token}", "X-Hospital-Subdomain": "default"},
    )
    assert non_super_admin_me.status_code == 200
    me_body = non_super_admin_me.json()
    assert me_body["is_superuser"] is False
    expected_admin_perms = sorted(
        p["code"] for p in all_perms if p["code"] != "break_glass:request"
    )
    assert me_body["permissions"] == expected_admin_perms
    assert "break_glass:request" not in me_body["permissions"]
    assert "*" not in me_body["permissions"]


def test_14_auth_me_deduplicates_multi_role_union_and_reflects_grants_and_revocations(
    client, superuser_headers
):
    """DEP-01: /api/auth/me returns deduplicated union across roles and reflects live grant/revocation."""
    all_perms = client.get("/v1/api/auth/permissions", headers=superuser_headers).json()
    perm_by_code = {p["code"]: p["id"] for p in all_perms}

    role_a = client.post(
        "/v1/api/auth/roles",
        headers=superuser_headers,
        json={"name": "Custom Clinic Intake", "description": "Overlap role A"},
    )
    role_b = client.post(
        "/v1/api/auth/roles",
        headers=superuser_headers,
        json={"name": "Custom Billing Desk", "description": "Overlap role B"},
    )
    assert role_a.status_code == 201
    assert role_b.status_code == 201
    role_a_id = role_a.json()["id"]
    role_b_id = role_b.json()["id"]

    assert client.post(
        f"/v1/api/auth/roles/{role_a_id}/permissions",
        headers=superuser_headers,
        json=[perm_by_code["patients:read"], perm_by_code["opd:read"]],
    ).status_code == 200
    assert client.post(
        f"/v1/api/auth/roles/{role_b_id}/permissions",
        headers=superuser_headers,
        json=[perm_by_code["patients:read"], perm_by_code["billing:read"]],
    ).status_code == 200

    assert client.post(
        "/v1/api/auth/users/doctor",
        headers=superuser_headers,
        json={
            "login_id": "MULTIROLES01",
            "email": "multirole@default.com",
            "password": "StaffPass123!",
            "full_name": "Multi Role Staff",
            "gender": "FEMALE",
            "role_ids": [role_a_id, role_b_id],
        },
    ).status_code == 201

    token = client.post(
        "/v1/api/auth/login",
        headers={"X-Hospital-Subdomain": "default"},
        json={"email": "multirole@default.com", "password": "StaffPass123!"},
    ).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}", "X-Hospital-Subdomain": "default"}

    initial_me = client.get("/v1/api/auth/me", headers=headers)
    assert initial_me.status_code == 200
    assert initial_me.json()["permissions"] == [
        "billing:read",
        "opd:read",
        "patients:read",
    ]

    # Grant an additional permission and verify immediate reflection on next /me request.
    assert client.post(
        f"/v1/api/auth/roles/{role_a_id}/permissions",
        headers=superuser_headers,
        json=[
            perm_by_code["patients:read"],
            perm_by_code["opd:read"],
            perm_by_code["diagnostics:read"],
        ],
    ).status_code == 200
    after_grant = client.get("/v1/api/auth/me", headers=headers)
    assert after_grant.status_code == 200
    assert after_grant.json()["permissions"] == [
        "billing:read",
        "diagnostics:read",
        "opd:read",
        "patients:read",
    ]

    # Revoke opd:read and diagnostics:read from role_a and verify immediate drop.
    assert client.post(
        f"/v1/api/auth/roles/{role_a_id}/permissions",
        headers=superuser_headers,
        json=[perm_by_code["patients:read"]],
    ).status_code == 200
    after_revoke = client.get("/v1/api/auth/me", headers=headers)
    assert after_revoke.status_code == 200
    assert after_revoke.json()["permissions"] == [
        "billing:read",
        "patients:read",
    ]

    # Revoke all remaining permissions across both roles -> empty permissions list.
    assert client.post(
        f"/v1/api/auth/roles/{role_a_id}/permissions",
        headers=superuser_headers,
        json=[],
    ).status_code == 200
    assert client.post(
        f"/v1/api/auth/roles/{role_b_id}/permissions",
        headers=superuser_headers,
        json=[],
    ).status_code == 200
    after_full_revoke = client.get("/v1/api/auth/me", headers=headers)
    assert after_full_revoke.status_code == 200
    assert after_full_revoke.json()["permissions"] == []


def test_15_auth_me_no_role_user_and_superuser_contract(
    client, superuser_headers, multi_tenant_env
):
    """DEP-01: No-role users receive []; superusers preserve is_superuser=True without '*' literal."""
    from sqlalchemy.orm import Session

    from backend.domains.identity.models import User, UserStatusEnum
    from backend.domains.identity.passwords import pwd_context
    from tests.conftest import _mint_test_headers

    engine = multi_tenant_env["tenant_engines"]["hms_default"]
    with Session(engine) as db:
        no_role_user = User(
            login_id="NOROLE001",
            email="norole@default.com",
            hashed_password=pwd_context.hash("StaffPass123!"),
            full_name="No Role User",
            status=UserStatusEnum.ACTIVE,
            is_superuser=False,
        )
        no_role_superuser = User(
            login_id="SUPER_NOROLE01",
            email="super_norole@default.com",
            hashed_password=pwd_context.hash("StaffPass123!"),
            full_name="Roleless Superuser",
            status=UserStatusEnum.ACTIVE,
            is_superuser=True,
        )
        db.add_all([no_role_user, no_role_superuser])
        db.commit()

    no_role_headers = _mint_test_headers(
        multi_tenant_env,
        "default",
        "norole@default.com",
        multi_tenant_env["tenant_keys"]["default"]["jwt"],
        "HQ-HYD-01",
    )
    no_role_me = client.get("/v1/api/auth/me", headers=no_role_headers)
    assert no_role_me.status_code == 200
    assert no_role_me.json()["is_superuser"] is False
    assert no_role_me.json()["roles"] == []
    assert no_role_me.json()["permissions"] == []

    all_perms = client.get("/v1/api/auth/permissions", headers=superuser_headers).json()
    expected_catalog = sorted(p["code"] for p in all_perms)

    superuser_me = client.get("/v1/api/auth/me", headers=superuser_headers)
    assert superuser_me.status_code == 200
    super_body = superuser_me.json()
    assert super_body["is_superuser"] is True
    assert "*" not in super_body["permissions"]
    assert super_body["permissions"] == expected_catalog

    roleless_super_headers = _mint_test_headers(
        multi_tenant_env,
        "default",
        "super_norole@default.com",
        multi_tenant_env["tenant_keys"]["default"]["jwt"],
        "HQ-HYD-01",
    )
    roleless_super_me = client.get("/v1/api/auth/me", headers=roleless_super_headers)
    assert roleless_super_me.status_code == 200
    roleless_body = roleless_super_me.json()
    assert roleless_body["is_superuser"] is True
    assert roleless_body["roles"] == []
    assert "*" not in roleless_body["permissions"]
    assert roleless_body["permissions"] == expected_catalog


def test_16_auth_me_schema_isolation_preserves_admin_users_contract(
    client, superuser_headers
):
    """DEP-01: AuthMeResponse requires permissions, while /users* preserves UserMeResponse without permissions."""
    with pytest.raises(ValidationError):
        AuthMeResponse(
            id=1,
            login_id="USER1",
            email="user1@default.com",
            full_name="User One",
            status="ACTIVE",
            is_superuser=False,
            roles=[],
        )

    users_res = client.get("/v1/api/auth/users", headers=superuser_headers)
    assert users_res.status_code == 200
    items = users_res.json()["items"]
    assert len(items) >= 1
    target = next(u for u in items if not u["is_superuser"])
    assert "permissions" not in target

    user_detail_res = client.get(f"/v1/api/auth/users/{target['id']}", headers=superuser_headers)
    assert user_detail_res.status_code == 200
    assert "permissions" not in user_detail_res.json()

    user_update_res = client.put(
        f"/v1/api/auth/users/{target['id']}",
        headers=superuser_headers,
        json={"full_name": target["full_name"]},
    )
    assert user_update_res.status_code == 200
    assert "permissions" not in user_update_res.json()
