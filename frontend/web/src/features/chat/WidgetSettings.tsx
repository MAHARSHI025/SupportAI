import type { WidgetConfig } from '@supportflow/contracts';
import { useMutation } from '@tanstack/react-query';
import { api } from '../../app/client';
import { State, Submit, useDesk, useRead, value } from '../support/shared';
export function WidgetSettings() {
  const query = useRead<WidgetConfig>('/widget');
  if (!query.data || query.error) return <State error={query.error} retry={query.refetch} />;
  return (
    <Editor key={query.data.version} config={query.data} refresh={() => void query.refetch()} />
  );
}
function Editor({ config: c, refresh }: { config: WidgetConfig; refresh: () => void }) {
  const { base } = useDesk();
  const mutation = useMutation({
    mutationFn: (body: object) => api(base + '/widget', body, 'PUT'),
    onSuccess: refresh,
  });
  return (
    <>
      <form
        className="sd-form sd-panel"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          mutation.mutate({
            version: c.version,
            enabled: f.has('enabled'),
            title: value(f, 'title'),
            position: value(f, 'position'),
            color: value(f, 'color'),
            welcome: value(f, 'welcome'),
            origins: value(f, 'origins').split(/\s+/),
          });
        }}
      >
        <label>
          Chat title
          <input name="title" maxLength={50} required defaultValue={c.title} />
        </label>
        <label className="sd-check">
          <input name="enabled" type="checkbox" defaultChecked={c.enabled} />
          Enable chat
        </label>
        <label>
          Launcher color
          <input name="color" type="color" defaultValue={c.color} style={{ height: 45 }} />
        </label>
        <label>
          Launcher position
          <select name="position" defaultValue={c.position}>
            <option value="left">Left</option>
            <option value="right">Right</option>
          </select>
        </label>
        <label className="wide">
          Welcome message
          <textarea name="welcome" required maxLength={300} defaultValue={c.welcome} />
        </label>
        <label className="wide">
          Allowed website origins
          <textarea rows={3} name="origins" required defaultValue={c.origins.join('\n')} />
          <p>
            One HTTPS origin per line, without paths or trailing slashes. Include {location.origin}{' '}
            for the demo and standalone chat.
          </p>
        </label>
        <Submit mutation={mutation}>Save widget</Submit>
      </form>
      {c.enabled && c.key && (
        <section className="sd-panel sd-pick">
          <h2>Install chat</h2>
          <p>Paste the script into a page on an allowed website.</p>
          <textarea
            readOnly
            aria-label="Embed script"
            onFocus={(e) => e.target.select()}
            value={
              '<script src="' +
              location.origin +
              '/supportflow.js" data-widget-key="' +
              c.key +
              '" async></script>'
            }
          />
          <div className="sd-tools">
            <a target="_blank" rel="noreferrer" href={'/widget-demo.html?key=' + c.key}>
              Open demo ↗
            </a>
            <a target="_blank" rel="noreferrer" href={'/chat/' + c.key}>
              Open customer chat ↗
            </a>
          </div>
        </section>
      )}
    </>
  );
}
