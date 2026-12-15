CREATE TABLE users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 email text UNIQUE NOT NULL CHECK (email=lower(email)),
 name text NOT NULL,
 password_hash text NOT NULL,
 verified_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE account_links (
 digest text PRIMARY KEY,
 purpose text NOT NULL CHECK(purpose IN ('register','reset')),
 email text NOT NULL,
 name text,
 password_hash text,
 expires_at timestamptz NOT NULL
);
CREATE INDEX links_email ON account_links(email,purpose);
CREATE TABLE user_sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES users(id),
 device text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 revoked_at timestamptz
);
CREATE INDEX sessions_user ON user_sessions(user_id) WHERE revoked_at IS NULL;
CREATE TABLE refresh_tokens (
 digest text PRIMARY KEY,
 session_id uuid NOT NULL REFERENCES user_sessions(id) ON DELETE CASCADE,
 consumed_at timestamptz
);
CREATE INDEX refresh_family ON refresh_tokens(session_id);
CREATE TABLE businesses (
 id uuid PRIMARY KEY,
 name text NOT NULL,
 timezone text NOT NULL,
 active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE roles (code text PRIMARY KEY);
INSERT INTO roles VALUES ('owner'),('admin'),('manager'),('agent');
CREATE TABLE role_permissions (
 role text NOT NULL REFERENCES roles(code),
 permission text NOT NULL,
 PRIMARY KEY(role,permission)
);
INSERT INTO role_permissions SELECT code,'team:read' FROM roles;
INSERT INTO role_permissions VALUES ('owner','agent:manage'),('admin','agent:manage'),('owner','role:manage');
CREATE TABLE business_members (
 business_id uuid REFERENCES businesses(id),
 user_id uuid REFERENCES users(id),
 role text NOT NULL REFERENCES roles(code),
 active boolean NOT NULL DEFAULT true,
 joined_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(business_id,user_id)
);
CREATE INDEX member_access ON business_members(user_id,business_id) WHERE active;
CREATE TABLE business_invitations (
 business_id uuid NOT NULL REFERENCES businesses(id),
 email text NOT NULL,
 role text NOT NULL REFERENCES roles(code) CHECK(role <> 'owner'),
 digest text UNIQUE NOT NULL,
 expires_at timestamptz NOT NULL,
 PRIMARY KEY(business_id,email)
);
-- A user's own rows allow listing workspaces before a business has been selected.
ALTER TABLE business_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE business_members FORCE ROW LEVEL SECURITY;
CREATE POLICY member_self ON business_members FOR SELECT
 USING (user_id::text=current_setting('app.user_id',true));
CREATE POLICY member_scope ON business_members
 USING (business_id::text=current_setting('app.business_id',true))
 WITH CHECK (business_id::text=current_setting('app.business_id',true));
ALTER TABLE businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE businesses FORCE ROW LEVEL SECURITY;
CREATE POLICY workspace_list ON businesses FOR SELECT USING (
 EXISTS (SELECT 1 FROM business_members m WHERE m.business_id=businesses.id AND m.active AND m.user_id::text=current_setting('app.user_id',true))
);
CREATE POLICY workspace_scope ON businesses
 USING (id::text=current_setting('app.business_id',true))
 WITH CHECK (id::text=current_setting('app.business_id',true));
ALTER TABLE business_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE business_invitations FORCE ROW LEVEL SECURITY;
CREATE POLICY invitation_scope ON business_invitations
 USING (business_id::text=current_setting('app.business_id',true))
 WITH CHECK (business_id::text=current_setting('app.business_id',true));
CREATE POLICY invitation_lookup ON business_invitations FOR SELECT
 USING (digest=current_setting('app.invite_digest',true));
