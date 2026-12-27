"use strict";

const { clubProvider, reservedIdentity } = require("../rugby/clubAccess");
const { normalizeGoogleUserId } = require("./providerIdentity");
const normalizeEmail=value=>String(value||"").trim().toLowerCase();
const validEmail=value=>/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(value);

const ROLES = Object.freeze({
  SUPER_ADMIN: "super_admin",
  ADMIN: "admin",
  OPERATOR: "operator",
  TRAINER: "trainer",
  USER: "user"
});

const PERMISSIONS = Object.freeze({
  OPS_READ_OBSERVABILITY: "ops.read_observability",
  OPS_MANAGE_ENFORCEMENT: "ops.manage_enforcement",
  GAMIFICATION_OPERATIONS_MANAGE: "gamification.operations.manage",
  OPS_READ_AUTHZ: "ops.read_authz",
  TRAINER_WORKSPACE_READ: "trainer.workspace.read",
  TRAINER_CLIENTS_READ: "trainer.clients.read",
  TRAINER_CLIENT_PROGRAMS_WRITE: "trainer.clients.programs.write",
  TRAINER_CLIENT_NOTES_READ: "trainer.clients.notes.read",
  TRAINER_CLIENT_NOTES_WRITE: "trainer.clients.notes.write",
  ADMIN_TRAINER_ASSIGNMENTS_MANAGE: "admin.trainer_assignments.manage",
  CLIENT_CRM_READ: "client.crm.read",
  CLIENT_MESSAGES_WRITE: "client.messages.write",
  EXERCISE_CONTENT_READ: "exercise.content.read",
  EXERCISE_CONTENT_MANAGE: "exercise.content.manage",
  EXERCISE_CONTENT_REVIEW: "exercise.content.review",
  EXERCISE_CONTENT_PUBLISH: "exercise.content.publish"
});

const ROLE_PERMISSIONS = Object.freeze({
  [ROLES.SUPER_ADMIN]: Object.values(PERMISSIONS),
  [ROLES.ADMIN]: Object.values(PERMISSIONS),
  [ROLES.OPERATOR]: [PERMISSIONS.OPS_READ_OBSERVABILITY, PERMISSIONS.OPS_READ_AUTHZ],
  [ROLES.TRAINER]: [PERMISSIONS.TRAINER_WORKSPACE_READ, PERMISSIONS.TRAINER_CLIENTS_READ,
    PERMISSIONS.TRAINER_CLIENT_PROGRAMS_WRITE, PERMISSIONS.TRAINER_CLIENT_NOTES_READ,
    PERMISSIONS.TRAINER_CLIENT_NOTES_WRITE, PERMISSIONS.CLIENT_CRM_READ, PERMISSIONS.CLIENT_MESSAGES_WRITE],
  [ROLES.USER]: []
});

function parseCsvList(raw) {
  return String(raw || "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function toLookup(items) {
  return new Set(items.map((v) => String(v).toLowerCase()));
}

function parseAuthorizationConfig(env = process.env) {
  const adminEmails = String(env.ADMIN_EMAILS || "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  const superAdminUserIds=parseCsvList(env.AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS);
  const explicitSeedEmail=normalizeEmail(env.LOGIN_SEED_EMAIL);
  // The configured seed is an owner binding only if its fixed account ID was already explicitly bootstrapped.
  // Do not infer ownership from ADMIN_EMAILS, a default seed email, or a registered password account.
  const superAdminEmails=[...new Set([...parseCsvList(env.AUTHZ_BOOTSTRAP_SUPER_ADMIN_EMAILS).map(normalizeEmail),...(superAdminUserIds.some(id=>id.toLowerCase()==="pilot_admin")&&validEmail(explicitSeedEmail)?[explicitSeedEmail]:[])])].filter(validEmail);
  return {
    adminEmails,
    bootstrap: {
      superAdminEmails,
      seedOwnerEmail: validEmail(explicitSeedEmail)&&superAdminEmails.includes(explicitSeedEmail)?explicitSeedEmail:null,
      superAdminUserIds,
      superAdminSubjects: parseCsvList(env.AUTHZ_BOOTSTRAP_SUPER_ADMIN_SUBJECTS)
    },
    roleAssignments: {
      adminUserIds: parseCsvList(env.AUTHZ_ADMIN_USER_IDS),
      adminSubjects: parseCsvList(env.AUTHZ_ADMIN_SUBJECTS),
      trainerUserIds: parseCsvList(env.AUTHZ_TRAINER_USER_IDS),
      trainerSubjects: parseCsvList(env.AUTHZ_TRAINER_SUBJECTS)
    }
  };
}

function createAuthorizationResolver(config = parseAuthorizationConfig(process.env)) {
  const adminEmails = toLookup(config.adminEmails || []);
  const bootstrapUserIds = toLookup(config.bootstrap.superAdminUserIds);
  const bootstrapEmails = toLookup((config.bootstrap.superAdminEmails||[]).map(normalizeEmail).filter(validEmail));
  const bootstrapSubjects = toLookup(config.bootstrap.superAdminSubjects);
  const adminUserIds = toLookup(config.roleAssignments.adminUserIds);
  const adminSubjects = toLookup(config.roleAssignments.adminSubjects);
  const trainerUserIds = toLookup(config.roleAssignments.trainerUserIds);
  const trainerSubjects = toLookup(config.roleAssignments.trainerSubjects);

  function resolveRole(auth) {
    if (!auth || !auth.userId) {
      return {
        role: ROLES.USER,
        permissions: ROLE_PERMISSIONS[ROLES.USER],
        isBootstrapSuperAdmin: false,
        resolutionReason: "anonymous_user"
      };
    }

    if (clubProvider(auth.provider) || reservedIdentity(auth.userId)) {
      return {
        role: ROLES.USER,
        permissions: ROLE_PERMISSIONS[ROLES.USER],
        isBootstrapSuperAdmin: false,
        resolutionReason: "rugby_club_identity"
      };
    }

    const userId = String(auth.userId || "").toLowerCase();
    const email = normalizeEmail(auth.email);
    const providerSubject = String(auth.providerSubject || "").toLowerCase();

    if ((userId && bootstrapUserIds.has(userId)) || (providerSubject && bootstrapSubjects.has(providerSubject))) {
      return {
        role: ROLES.SUPER_ADMIN,
        permissions: ROLE_PERMISSIONS[ROLES.SUPER_ADMIN],
        isBootstrapSuperAdmin: true,
        resolutionReason: "bootstrap_allowlist"
      };
    }

    // A deployment-pinned seed owner can authenticate with the existing server-side seed credential.
    // This proof is issued only after successful seed password authentication, not public registration.
    if(userId==="pilot_admin" && auth.userId==="pilot_admin" && email && email===config.bootstrap.seedOwnerEmail && bootstrapEmails.has(email) && auth.provider==="password" && auth.providerVerified===true && auth.identityClass==="provider_verified" && auth.seedOwnerCredentialVerified===true && normalizeEmail(auth.providerSubject)===email) {
      return {role:ROLES.SUPER_ADMIN,permissions:ROLE_PERMISSIONS[ROLES.SUPER_ADMIN],isBootstrapSuperAdmin:true,resolutionReason:"verified_bootstrap_seed_owner"};
    }

    // Only a server-verified provider mailbox assertion can activate this explicit owner binding.
    // Registered password accounts authenticate a credential, not ownership of the email address.
    if(email && bootstrapEmails.has(email) && auth.provider==="google_oidc_verified" && auth.providerVerified===true && auth.providerEmailVerified===true && auth.identityClass==="provider_verified" && auth.providerSubject && auth.userId===normalizeGoogleUserId(auth.providerSubject)) {
      return {role:ROLES.SUPER_ADMIN,permissions:ROLE_PERMISSIONS[ROLES.SUPER_ADMIN],isBootstrapSuperAdmin:true,resolutionReason:"verified_bootstrap_owner_email"};
    }

    if ((userId && adminUserIds.has(userId)) || (providerSubject && adminSubjects.has(providerSubject))) {
      return {
        role: ROLES.ADMIN,
        permissions: ROLE_PERMISSIONS[ROLES.ADMIN],
        isBootstrapSuperAdmin: false,
        resolutionReason: "configured_admin"
      };
    }

    if (email && adminEmails.has(email)) {
      return {
        role: ROLES.ADMIN,
        permissions: ROLE_PERMISSIONS[ROLES.ADMIN],
        isBootstrapSuperAdmin: false,
        resolutionReason: "admin_email_allowlist"
      };
    }

    if ((userId && trainerUserIds.has(userId)) || (providerSubject && trainerSubjects.has(providerSubject))) {
      return {
        role: ROLES.TRAINER,
        permissions: ROLE_PERMISSIONS[ROLES.TRAINER],
        isBootstrapSuperAdmin: false,
        resolutionReason: "configured_trainer"
      };
    }

    return {
      role: ROLES.USER,
      permissions: ROLE_PERMISSIONS[ROLES.USER],
      isBootstrapSuperAdmin: false,
      resolutionReason: "default_user"
    };
  }

  function hasPermission(authz, permission) {
    if (!authz) return false;
    if (authz.role === ROLES.SUPER_ADMIN) return true;
    return Array.isArray(authz.permissions) && authz.permissions.includes(permission);
  }

  function describe() {
    return {
      roles: Object.values(ROLES),
      permissions: Object.values(PERMISSIONS),
      rolePermissionMap: ROLE_PERMISSIONS,
      bootstrapConfigured: {
        hasSuperAdminEmailAllowlist: bootstrapEmails.size > 0,
        superAdminEmailCount: bootstrapEmails.size,
        hasSuperAdminUserIdAllowlist: config.bootstrap.superAdminUserIds.length > 0,
        hasSuperAdminSubjectAllowlist: config.bootstrap.superAdminSubjects.length > 0,
        superAdminUserIdCount: config.bootstrap.superAdminUserIds.length,
        superAdminSubjectCount: config.bootstrap.superAdminSubjects.length
      },
      roleAssignmentCounts: {
        adminEmailCount: (config.adminEmails || []).length,
        adminUserIdCount: config.roleAssignments.adminUserIds.length,
        adminSubjectCount: config.roleAssignments.adminSubjects.length,
        trainerUserIdCount: config.roleAssignments.trainerUserIds.length,
        trainerSubjectCount: config.roleAssignments.trainerSubjects.length
      }
    };
  }

  return {
    ROLES,
    PERMISSIONS,
    resolveRole,
    hasPermission,
    describe,
    rawConfig: config
  };
}

module.exports = {
  ROLES,
  PERMISSIONS,
  ROLE_PERMISSIONS,
  parseAuthorizationConfig,
  createAuthorizationResolver
};
