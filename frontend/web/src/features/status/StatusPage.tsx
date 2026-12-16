import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, ConfigProvider, theme, Tooltip } from 'antd';
import {
  ArrowUpRight,
  CheckCircle2,
  CircleAlert,
  CircleDashed,
  Database,
  FileJson2,
  MessagesSquare,
  Leaf,
  Moon,
  RefreshCw,
  Server,
  Sun,
  Zap,
} from 'lucide-react';
import { getHealth } from './api';
import { Stack } from './Stack';

const services = [
  ['api', 'SupportFlow API', 'REST API', Server],
  ['postgres', 'PostgreSQL', 'Relational data & vectors', Database],
  ['mongo', 'MongoDB', 'Conversation storage', Leaf],
  ['redis', 'Redis', 'Cache & queues', Zap],
] as const;

import { notify } from '../../app/Feedback';
export function StatusPage() {
  const [dark, setDark] = useState(() => localStorage.getItem('theme') === 'dark');
  const query = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => getHealth(signal),
    refetchInterval: 30000,
    retry: false,
  });
  const { data, isPending, isFetching, isError } = query;
  const good =
    !isError &&
    data?.running &&
    services.every(([key]) => key === 'api' || data.checks?.[key] === 'up');
  const status = isPending
    ? 'Checking services'
    : isError
      ? 'API unavailable'
      : good
        ? 'All systems operational'
        : 'Service disruption';
  const Icon = isPending ? CircleDashed : good ? CheckCircle2 : CircleAlert;
  const lastCheck = Math.max(query.dataUpdatedAt, query.errorUpdatedAt);
  const mode = dark ? 'light' : 'dark';
  return (
    <ConfigProvider
      theme={{
        algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
        token: { colorPrimary: '#594be1', borderRadius: 9, fontFamily: 'inherit' },
      }}
    >
      <div className={'shell ' + (dark ? 'dark' : '')}>
        <header>
          <div className="frame flex items-center justify-between">
            <a href="/" className="brand flex items-center">
              <span>
                <MessagesSquare size={23} strokeWidth={2.4} />
              </span>
              SupportFlow <b>AI</b>
            </a>
            <nav className="flex items-center gap-4">
              {import.meta.env.DEV && (
                <a
                  href="/docs"
                  className="flex items-center gap-2"
                  target="_blank"
                  rel="noreferrer"
                >
                  <FileJson2 size={16} />
                  API docs
                  <ArrowUpRight size={14} />
                </a>
              )}
              <Tooltip title={'Switch to ' + mode + ' mode'}>
                <Button
                  type="text"
                  aria-label={'Switch to ' + mode + ' mode'}
                  onClick={() => {
                    localStorage.setItem('theme', mode);
                    setDark(!dark);
                  }}
                  icon={dark ? <Sun size={19} /> : <Moon size={19} />}
                />
              </Tooltip>
            </nav>
          </div>
        </header>
        <main className="frame">
          <div className="flex justify-between items-center gap-3">
            <div>
              <h1>System status</h1>
              <p className="timestamp">
                {lastCheck
                  ? 'Last checked at ' + new Date(lastCheck).toLocaleTimeString()
                  : 'Waiting for first check'}
              </p>
            </div>
            <Button
              className="refresh"
              size="large"
              loading={isFetching}
              icon={<RefreshCw size={16} />}
              onClick={() =>
                void query
                  .refetch()
                  .then((result) =>
                    notify(
                      result.isError
                        ? 'Could not refresh service status'
                        : 'Service status refreshed',
                      result.isError,
                    ),
                  )
              }
            >
              {isError ? 'Retry' : 'Refresh'}
            </Button>
          </div>
          <section className="summary" aria-live="polite">
            <div className="relative z-10">
              <div className={'indicator ' + (good ? 'green' : isPending ? 'neutral' : 'amber')}>
                <Icon size={23} />
              </div>
              <h2>{status}</h2>
              <p>
                {isPending
                  ? 'Connecting to SupportFlow services…'
                  : isError
                    ? 'Check the API connection and try again.'
                    : good
                      ? 'All four services passed their latest checks.'
                      : 'One or more services need attention.'}
              </p>
            </div>
            <Stack />
          </section>
          <section className="panel">
            <div className="panelTitle flex items-center justify-between">
              <h2>Service health</h2>
              <span className="flex gap-2 items-center">
                <RefreshCw size={13} />
                Every 30 seconds
              </span>
            </div>
            <ul>
              {services.map(([id, name, detail, ServiceIcon]) => {
                const state = isPending
                  ? 'Checking'
                  : id === 'api'
                    ? data?.running && !isError
                      ? 'Operational'
                      : 'Unavailable'
                    : isError || !data?.checks
                      ? 'Unknown'
                      : data.checks[id] === 'up'
                        ? 'Operational'
                        : 'Unavailable';
                return (
                  <li key={id} className="flex items-center">
                    <span className={'serviceIcon ' + id}>
                      <ServiceIcon size={21} />
                    </span>
                    <div className="details">
                      <strong>{name}</strong>
                      <span>{detail}</span>
                    </div>
                    <span
                      className={
                        'badge ' +
                        (state === 'Operational'
                          ? 'green'
                          : state === 'Unavailable'
                            ? 'amber'
                            : 'neutral')
                      }
                    >
                      <i />
                      {state}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        </main>
      </div>
    </ConfigProvider>
  );
}
