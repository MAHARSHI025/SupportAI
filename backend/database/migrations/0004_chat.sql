CREATE TABLE chat_widgets (
 business_id uuid PRIMARY KEY REFERENCES businesses(id),
 public_key uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
 enabled boolean NOT NULL,
 title text NOT NULL,
 welcome text NOT NULL,
 color text NOT NULL CHECK(color ~ '^#[0-9a-fA-F]{6}$'),
 position text NOT NULL CHECK(position IN ('left','right')),
 origins text[] NOT NULL,
 version integer NOT NULL DEFAULT 1
);
ALTER TABLE chat_widgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_widgets FORCE ROW LEVEL SECURITY;
CREATE POLICY widget_scope ON chat_widgets
 USING (business_id::text=current_setting('app.business_id',true))
 WITH CHECK (business_id::text=current_setting('app.business_id',true));
CREATE POLICY widget_discovery ON chat_widgets FOR SELECT
 USING (enabled AND public_key::text=current_setting('app.widget_key',true));
