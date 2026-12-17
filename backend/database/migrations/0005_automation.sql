-- Only opaque tenant IDs are discoverable before opening the transaction scope.
CREATE TABLE worker_directory (business_id uuid PRIMARY KEY REFERENCES businesses);
CREATE POLICY migration_directory ON businesses FOR SELECT USING (true);
INSERT INTO worker_directory SELECT id FROM businesses;
DROP POLICY migration_directory ON businesses;
CREATE FUNCTION register_workspace() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO worker_directory VALUES(NEW.id);
 RETURN NEW;
END $$;
CREATE TRIGGER register_workspace AFTER INSERT ON businesses FOR EACH ROW EXECUTE FUNCTION register_workspace();

ALTER TABLE outbox_events ADD COLUMN eligible boolean NOT NULL DEFAULT false,
 ADD COLUMN attempts integer NOT NULL DEFAULT 0,
 ADD COLUMN retry_at timestamptz NOT NULL DEFAULT now(),
 ADD COLUMN failed_at timestamptz;
ALTER TABLE outbox_events ALTER COLUMN eligible SET DEFAULT true;
ALTER TABLE tickets ADD COLUMN routing_retry timestamptz;
ALTER TABLE tickets ALTER COLUMN routing_retry SET DEFAULT now()+interval '1 minute';
CREATE INDEX auto_queue ON tickets(business_id,routing_retry) WHERE agent_id IS NULL;
CREATE TABLE automation_settings (
 business_id uuid PRIMARY KEY REFERENCES businesses,
 version integer NOT NULL, policy jsonb NOT NULL, configured_by uuid NOT NULL,
 cursor_id uuid, updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(business_id,configured_by) REFERENCES business_members
);
CREATE TABLE agent_presence (
 business_id uuid,user_id uuid,last_seen timestamptz NOT NULL,
 PRIMARY KEY(business_id,user_id),
 FOREIGN KEY(business_id,user_id) REFERENCES business_members
);
CREATE TABLE notification_preferences (
 business_id uuid,user_id uuid,email boolean NOT NULL,in_app boolean NOT NULL,
 PRIMARY KEY(business_id,user_id),
 FOREIGN KEY(business_id,user_id) REFERENCES business_members
);
CREATE TABLE notifications (
 business_id uuid, id uuid DEFAULT gen_random_uuid(), user_id uuid NOT NULL,
 ticket_id uuid,message text NOT NULL,dedupe text NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 read_at timestamptz, visible boolean NOT NULL,delivery text NOT NULL CHECK(delivery IN ('none','pending','sent','failed','cancelled')),
 attempts integer NOT NULL DEFAULT 0,retry_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(business_id,id), UNIQUE(business_id,user_id,dedupe),
 FOREIGN KEY(business_id,user_id) REFERENCES business_members,
 FOREIGN KEY(business_id,ticket_id) REFERENCES tickets
);
CREATE INDEX personal_inbox ON notifications(business_id,user_id,created_at DESC) WHERE visible;
CREATE INDEX outgoing_mail ON notifications(business_id,retry_at) WHERE delivery='pending';
CREATE TABLE automation_runs (
 business_id uuid,id uuid DEFAULT gen_random_uuid(),ticket_id uuid,event text NOT NULL,outcome text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(business_id,id),FOREIGN KEY(business_id,ticket_id) REFERENCES tickets
);
CREATE INDEX recent_runs ON automation_runs (business_id,created_at DESC);
CREATE TABLE sla_cycles (
 business_id uuid,ticket_id uuid,cycle integer,
 started_at timestamptz NOT NULL,first_at timestamptz,resolved_at timestamptz,
 paused_at timestamptz,pauses jsonb NOT NULL DEFAULT '[]',
 response_due timestamptz,resolution_due timestamptz,
 next_check timestamptz, dirty boolean NOT NULL DEFAULT true,
 alerted text[] NOT NULL DEFAULT '{}',
 PRIMARY KEY(business_id,ticket_id,cycle),
 FOREIGN KEY(business_id,ticket_id) REFERENCES tickets
);
CREATE INDEX sla_pending ON sla_cycles(business_id,next_check) WHERE next_check IS NOT NULL;
CREATE INDEX sla_dirty ON sla_cycles(business_id) WHERE dirty;
CREATE FUNCTION track_cycle() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE stamp timestamptz:=clock_timestamp(); n integer;
BEGIN
 SELECT max(cycle) INTO n FROM sla_cycles WHERE business_id=NEW.business_id AND ticket_id=NEW.id;
 IF n IS NULL OR (NEW.status='reopened' AND OLD.status IN ('closed','resolved')) THEN
  INSERT INTO sla_cycles(business_id,ticket_id,cycle,started_at,paused_at,resolved_at)
  VALUES(NEW.business_id,NEW.id,coalesce(n,0)+1,CASE WHEN TG_OP='INSERT' THEN NEW.created_at ELSE stamp END,
  CASE WHEN NEW.status='waiting_customer' THEN stamp END,NEW.resolved_at);
 ELSE
  UPDATE sla_cycles SET dirty=true, resolved_at=NEW.resolved_at,
   pauses=CASE WHEN paused_at IS NOT NULL AND NEW.status<>'waiting_customer'
     THEN pauses || jsonb_build_array(jsonb_build_array(paused_at,stamp)) ELSE pauses END,
   paused_at=CASE WHEN NEW.status='waiting_customer' THEN coalesce(paused_at,stamp) END
  WHERE business_id=NEW.business_id AND ticket_id=NEW.id AND cycle=n;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER ticket_clock AFTER INSERT OR UPDATE OF status,priority,department_id,category_id ON tickets
 FOR EACH ROW EXECUTE FUNCTION track_cycle();
CREATE TABLE chat_signals (
 business_id uuid REFERENCES businesses, signal text, ticket_id uuid,kind text NOT NULL, created_at timestamptz NOT NULL,
 processed_at timestamptz,agent_id uuid,PRIMARY KEY(business_id,signal),FOREIGN KEY(business_id,ticket_id) REFERENCES tickets,
 FOREIGN KEY(business_id,agent_id) REFERENCES business_members
);
CREATE INDEX chat_pending ON chat_signals(business_id,created_at) WHERE processed_at IS NULL;
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['automation_settings','agent_presence','notification_preferences','notifications','automation_runs','sla_cycles','chat_signals']
 LOOP
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY tenant ON %I USING (business_id::text=current_setting(''app.business_id'',true)) WITH CHECK (business_id::text=current_setting(''app.business_id'',true))',t);
 END LOOP;
END $$;
