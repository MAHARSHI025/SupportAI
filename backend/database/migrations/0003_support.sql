INSERT INTO role_permissions SELECT code,p FROM roles CROSS JOIN unnest(ARRAY[
 'support:read','customer:write','ticket:write']) p;
INSERT INTO role_permissions SELECT code,'routing:manage' FROM roles WHERE code IN ('owner','admin','manager');
INSERT INTO role_permissions SELECT code,'settings:manage' FROM roles WHERE code IN ('owner','admin');

CREATE TABLE support_settings (
 business_id uuid PRIMARY KEY REFERENCES businesses(id),
 prefix text NOT NULL CHECK(prefix ~ '^[A-Z]{2,8}$'),
 language text NOT NULL,
 hours jsonb NOT NULL,
 holidays date[] NOT NULL,
 version integer NOT NULL DEFAULT 1
);
CREATE TABLE ticket_counters (
 business_id uuid PRIMARY KEY REFERENCES businesses(id),
 last_number bigint NOT NULL CHECK(last_number>0)
);
CREATE TABLE departments (
 business_id uuid REFERENCES businesses(id),
 id uuid DEFAULT gen_random_uuid(),
 name text NOT NULL,
 active boolean NOT NULL DEFAULT true,
 version integer NOT NULL DEFAULT 1,
 PRIMARY KEY(business_id,id)
);
CREATE UNIQUE INDEX department_names ON departments (business_id,lower(name));
CREATE TABLE department_members (
 business_id uuid,
 department_id uuid,
 user_id uuid,
 PRIMARY KEY(business_id,department_id,user_id),
 FOREIGN KEY(business_id,department_id) REFERENCES departments,
 FOREIGN KEY(business_id,user_id) REFERENCES business_members
);
CREATE TABLE ticket_categories (
 business_id uuid REFERENCES businesses(id),
 id uuid DEFAULT gen_random_uuid(),
 name text NOT NULL,
 active boolean NOT NULL DEFAULT true,
 version integer NOT NULL DEFAULT 1,
 PRIMARY KEY(business_id,id)
);
CREATE UNIQUE INDEX category_names ON ticket_categories (business_id,lower(name));
CREATE TABLE custom_fields (
 business_id uuid REFERENCES businesses(id),
 id uuid DEFAULT gen_random_uuid(),
 name text NOT NULL,
 target text NOT NULL CHECK(target IN ('ticket','customer')),
 kind text NOT NULL CHECK(kind IN ('text','number','date','boolean')),
 required boolean NOT NULL,
 active boolean NOT NULL DEFAULT true,
 version integer NOT NULL DEFAULT 1,
 PRIMARY KEY(business_id,id)
);
CREATE UNIQUE INDEX field_names ON custom_fields (business_id,target,lower(name));
CREATE TABLE customers (
 business_id uuid REFERENCES businesses(id),
 id uuid DEFAULT gen_random_uuid(),
 name text NOT NULL,
 email text NOT NULL CHECK(email=lower(email)),
 phone text NOT NULL,
 country text NOT NULL,
 company text NOT NULL,
 tags text[] NOT NULL,
 notes text NOT NULL,
 fields jsonb NOT NULL CHECK(jsonb_typeof(fields)='object'),
 active boolean NOT NULL DEFAULT true,
 first_interaction timestamptz,
 last_interaction timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 version integer NOT NULL DEFAULT 1,
 PRIMARY KEY(business_id,id),
 UNIQUE(business_id,email)
);
CREATE INDEX customer_recent ON customers (business_id,updated_at DESC,id);
CREATE INDEX customer_names ON customers (business_id,lower(name),id);
CREATE TABLE tickets (
 business_id uuid REFERENCES businesses(id),
 id uuid DEFAULT gen_random_uuid(),
 number text NOT NULL,
 customer_id uuid NOT NULL,
 subject text NOT NULL,
 description text NOT NULL,
 priority text NOT NULL CHECK(priority IN ('low','medium','high','urgent')),
 status text NOT NULL CHECK(status IN ('open','assigned','in_progress','waiting_customer','waiting_internal','resolved','closed','reopened')),
 source text NOT NULL CHECK(source IN ('manual','website','live_chat','email','api')),
 agent_id uuid,
 department_id uuid,
 category_id uuid,
 tags text[] NOT NULL,
 fields jsonb NOT NULL CHECK(jsonb_typeof(fields)='object'),
 resolved_at timestamptz,
 created_by uuid NOT NULL,
 updated_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 version integer NOT NULL DEFAULT 1,
 PRIMARY KEY(business_id,id),
 UNIQUE(business_id,number),
 FOREIGN KEY(business_id,customer_id) REFERENCES customers,
 FOREIGN KEY(business_id,agent_id) REFERENCES business_members,
 FOREIGN KEY(business_id,department_id) REFERENCES departments,
 FOREIGN KEY(business_id,category_id) REFERENCES ticket_categories,
 FOREIGN KEY(business_id,created_by) REFERENCES business_members,
 FOREIGN KEY(business_id,updated_by) REFERENCES business_members,
 CHECK(status <> 'assigned' OR agent_id IS NOT NULL),
 CHECK(status <> 'open' OR agent_id IS NULL)
);
CREATE INDEX ticket_queue ON tickets (business_id,updated_at DESC,id);
CREATE INDEX ticket_state ON tickets (business_id,status,updated_at DESC,id);
CREATE INDEX ticket_owner ON tickets (business_id,agent_id,updated_at DESC,id);
CREATE INDEX ticket_history ON tickets (business_id,customer_id,updated_at DESC,id);
CREATE TABLE ticket_activities (
 business_id uuid,
 ticket_id uuid,
 version integer,
 actor_id uuid NOT NULL,
 changes jsonb NOT NULL,
 note text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(business_id,ticket_id,version),
 FOREIGN KEY(business_id,ticket_id) REFERENCES tickets,
 FOREIGN KEY(business_id,actor_id) REFERENCES business_members
);
CREATE TABLE audit_logs (
 business_id uuid REFERENCES businesses(id),
 id uuid DEFAULT gen_random_uuid(),
 actor_id uuid NOT NULL,
 event text NOT NULL,
 resource_id uuid NOT NULL,
 version integer NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(business_id,id),
 FOREIGN KEY(business_id,actor_id) REFERENCES business_members
);
CREATE INDEX audit_by_resource ON audit_logs (business_id,resource_id,created_at);
CREATE TABLE outbox_events (
 business_id uuid,
 id uuid,
 schema_version integer NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 published_at timestamptz,
 PRIMARY KEY(business_id,id),
 FOREIGN KEY(business_id,id) REFERENCES audit_logs
);
CREATE INDEX pending_events ON outbox_events (business_id,created_at) WHERE published_at IS NULL;

DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['support_settings','ticket_counters','departments','department_members',
 'ticket_categories','custom_fields','customers','tickets','ticket_activities','audit_logs','outbox_events']
 LOOP
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY tenant ON %I USING (business_id::text=current_setting(''app.business_id'',true)) WITH CHECK (business_id::text=current_setting(''app.business_id'',true))',t);
 END LOOP;
END $$;
