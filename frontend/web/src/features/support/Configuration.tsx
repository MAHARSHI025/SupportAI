import { useState } from 'react';
import { WidgetSettings } from '../chat/WidgetSettings';
import type { Entry, Department, Field } from '@supportflow/contracts';
import { Options, Submit, label, split, useDesk, useSave, value } from './shared';
const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
function Preferences() {
  const { settings: s } = useDesk();
  const save = useSave('/settings', 'PUT');
  return (
    <form
      className="sd-form sd-panel"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        save.mutate({
          version: s.version,
          name: value(f, 'name'),
          timezone: value(f, 'timezone'),
          prefix: value(f, 'prefix').toUpperCase(),
          language: value(f, 'language'),
          hours: days.map((d) => value(f, d) || 'closed'),
          holidays: split(value(f, 'holidays')),
        });
      }}
    >
      <label>
        Business name
        <input required minLength={2} maxLength={80} name="name" defaultValue={s.name} />
      </label>
      <label>
        Time zone
        <select name="timezone" defaultValue={s.timezone}>
          {Array.from(new Set([s.timezone, 'UTC', ...Intl.supportedValuesOf('timeZone')])).map(
            (z) => (
              <option key={z}>{z}</option>
            ),
          )}
        </select>
      </label>
      <label>
        Ticket prefix
        <input
          required
          name="prefix"
          pattern="[a-zA-Z]{2,8}"
          title="2 to 8 letters"
          defaultValue={s.prefix}
        />
      </label>
      <label>
        Default language code
        <input
          name="language"
          required
          pattern="[a-z]{2}(-[A-Z]{2})?"
          placeholder="en"
          defaultValue={s.language}
        />
      </label>
      <div className="wide">
        <h2>Business hours</h2>
        <p>Use local 24-hour time, for example 09:00-17:00. Leave closed days blank.</p>
      </div>
      {days.map((d, i) => (
        <label key={d}>
          {d}
          <input
            name={d}
            pattern="[0-2][0-9]:[0-5][0-9]-[0-2][0-9]:[0-5][0-9]"
            placeholder="Closed"
            defaultValue={s.hours[i] === 'closed' ? '' : s.hours[i]}
          />
        </label>
      ))}
      <label className="wide">
        Holidays
        <input
          name="holidays"
          defaultValue={s.holidays.join(', ')}
          placeholder="YYYY-MM-DD, YYYY-MM-DD"
        />
      </label>
      <Submit mutation={save}>Save settings</Submit>
    </form>
  );
}
type Section = 'departments' | 'categories' | 'fields';
type Item = Entry | Field | Department;
function Editor({ section, entry, close }: { section: Section; entry?: Item; close: () => void }) {
  const { agents } = useDesk();
  const field = entry && 'kind' in entry ? entry : undefined;
  const save = useSave('/' + section, 'POST', close);
  return (
    <form
      className="sd-form sd-panel"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        save.mutate({
          id: entry?.id,
          version: entry?.version ?? 0,
          name: value(f, 'name'),
          active: f.has('active'),
          ...(section === 'departments' ? { members: f.getAll('members') } : {}),
          ...(section === 'fields'
            ? {
                target: field?.target ?? value(f, 'target'),
                kind: field?.kind ?? value(f, 'kind'),
                required: f.has('required'),
              }
            : {}),
        });
      }}
    >
      <label>
        Name
        <input name="name" required maxLength={60} defaultValue={entry?.name} />
      </label>
      <label className="sd-check">
        <input type="checkbox" name="active" defaultChecked={entry?.active ?? true} />
        Active
      </label>
      {section === 'departments' && (
        <fieldset className="wide">
          <legend>Agents available for assignment</legend>
          {agents.map((a) => (
            <label key={a.id} className="sd-check">
              <input
                type="checkbox"
                name="members"
                value={a.id}
                defaultChecked={entry && 'members' in entry && entry.members.includes(a.id)}
              />
              {a.name} · {a.email}
            </label>
          ))}
        </fieldset>
      )}
      {section === 'fields' && (
        <>
          <label>
            Applies to
            <select name="target" disabled={!!entry} defaultValue={field?.target}>
              <Options values={['ticket', 'customer']} />
            </select>
          </label>
          <label>
            Data type
            <select name="kind" disabled={!!entry} defaultValue={field?.kind}>
              <Options values={['text', 'number', 'date', 'boolean']} />
            </select>
          </label>
          <label className="sd-check">
            <input type="checkbox" name="required" defaultChecked={field?.required} />
            Required on save
          </label>
        </>
      )}
      <Submit mutation={save}>
        {entry
          ? 'Save changes'
          : 'Add ' +
            { fields: 'field', departments: 'department', categories: 'category' }[section]}
      </Submit>
      {entry && (
        <button type="button" onClick={close}>
          Cancel
        </button>
      )}
    </form>
  );
}
function Directory({ section }: { section: Section }) {
  const items = useDesk()[section];
  const [entry, set] = useState<Item>();
  const [revision, reset] = useState(0);
  return (
    <>
      <Editor
        section={section}
        key={entry?.id ?? revision}
        entry={entry}
        close={() => {
          set(undefined);
          reset(revision + 1);
        }}
      />
      {items.length ? (
        <div className="sd-panel">
          {items.map((i) => (
            <div key={i.id} className="sd-entry">
              <div>
                <strong>{i.name}</strong>
                <p>
                  {i.active ? 'Active' : 'Archived'}
                  {'members' in i
                    ? ' · ' + i.members.length + ' agents'
                    : 'kind' in i
                      ? ' · ' +
                        label(i.target) +
                        ' · ' +
                        label(i.kind) +
                        (i.required ? ' · Required' : '')
                      : ''}
                </p>
              </div>
              <button className="sd-outline" onClick={() => set(i)}>
                Edit
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p>No {section} configured yet.</p>
      )}
    </>
  );
}
export function Configuration() {
  const { permissions, settings } = useDesk();
  const admin = permissions.includes('settings:manage');
  const [tab, set] = useState<Section | 'business' | 'widget'>(admin ? 'business' : 'departments');
  return (
    <>
      <h1>Settings</h1>
      <div className="sd-tabs">
        {(['business', 'departments', 'categories', 'fields', 'widget'] as const)
          .filter((t) => admin || t === 'departments' || t === 'categories')
          .map((t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => set(t)}>
              {t === 'fields' ? 'Custom fields' : label(t)}
            </button>
          ))}
      </div>
      {tab === 'widget' ? (
        <WidgetSettings />
      ) : tab === 'business' ? (
        <Preferences key={settings.version} />
      ) : (
        <Directory section={tab} key={tab} />
      )}
    </>
  );
}
