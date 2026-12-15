import { useState } from 'react';
import { Link } from 'react-router';
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  CheckCheck,
  ChevronDown,
  Headset,
  MailCheck,
  MessagesSquare,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserRound,
  UsersRound,
} from 'lucide-react';

export function Logo() {
  return (
    <Link to="/" className="sf-logo">
      <span>
        <MessagesSquare size={22} strokeWidth={2.2} />
      </span>
      SupportFlow <b>AI</b>
    </Link>
  );
}
const examples = [
  [
    'When does my order ship?',
    'Orders leave our warehouse in 1–2 business days.',
    'Can I change my delivery address?',
    'Of course. I’ll check whether your order has shipped first.',
  ],
  [
    'Can I return a gift?',
    'You can return gifts within 30 days with a gift receipt.',
    'I lost the receipt. Can you help?',
    'I can help look it up. Do you have an order number?',
  ],
  [
    'Where can I see my invoices?',
    'Open Billing and select Invoice history.',
    'My last invoice is missing.',
    'I’ll check the billing period and find the right invoice.',
  ],
];
export function Preview() {
  const [index, set] = useState(0);
  const [first, answer, second, reply] = examples[index]!;
  return (
    <div className="sf-preview">
      <div className="sf-chat">
        <div className="sf-chat-head">
          <span className="sf-mark">
            <Headset size={21} />
          </span>
          <div>
            <strong>Customer support</strong>
            <small>
              <i />
              Online
            </small>
          </div>
          <Sparkles size={18} />
        </div>
        <div key={index} className="sf-thread" aria-live="polite">
          <div className="out">
            {first}
            <CheckCheck size={15} />
          </div>
          <div className="in">
            <span>
              <Bot size={18} />
            </span>
            <div>
              <b>Flow AI</b>
              {answer}
            </div>
          </div>
          <div className="out">
            {second}
            <CheckCheck size={15} />
          </div>
          <div className="handoff">
            <span />
            <UsersRound size={14} /> Maya joined the conversation
            <span />
          </div>
          <div className="in human">
            <span>MK</span>
            <div>
              <b>
                Maya <em>Support agent</em>
              </b>
              {reply}
            </div>
          </div>
        </div>
      </div>
      <div className="sf-caption">
        Example conversation
        <button onClick={() => set((index + 1) % examples.length)}>
          <RefreshCw size={14} /> Next example
        </button>
      </div>
    </div>
  );
}
export function Landing({ signed }: { signed: boolean }) {
  return (
    <div className="sf-site">
      <div className="sf-bar">
        <div className="sf-width">
          <Logo />
          <div className="sf-links">
            <a href="#workflow">How it works</a>
            <a href="#questions">FAQ</a>
            <Link to="/status">System status</Link>
          </div>
          <div className="sf-actions">
            {!signed && <Link to="/login">Log in</Link>}
            <Link className="sf-btn" to={signed ? '/workspaces' : '/signup'}>
              {signed ? 'Open workspace' : 'Get started'}
              <ArrowUpRight size={16} />
            </Link>
          </div>
        </div>
      </div>
      <main>
        <section className="sf-hero sf-width">
          <div>
            <div className="sf-kicker">
              <Sparkles size={15} /> AI-powered customer support
            </div>
            <h1>
              Fast answers.
              <br />
              Human help
              <br />
              <span>when it counts.</span>
            </h1>
            <p>
              Give customers quick answers to everyday questions. When they need your team, bring a
              person into the same conversation.
            </p>
            <div className="sf-actions">
              <Link className="sf-btn" to={signed ? '/workspaces' : '/signup'}>
                {signed ? 'Open workspace' : 'Create workspace'}
                <ArrowRight size={18} />
              </Link>
              <a className="sf-btn secondary" href="#workflow">
                How it works
                <ChevronDown size={17} />
              </a>
            </div>
          </div>
          <Preview />
        </section>
        <section className="sf-section sf-width" id="workflow">
          <h2>Bring your support team together</h2>
          <div className="sf-columns">
            {[
              [
                MailCheck,
                'Verify your email',
                'Use your work address and follow the link to set your password.',
              ],
              [
                ShieldCheck,
                'Set up a workspace',
                'Give your business a name and choose its local time zone.',
              ],
              [
                UsersRound,
                'Invite teammates',
                'Choose who can manage the team and who can join as an agent.',
              ],
            ].map(([Icon, title, details]) => {
              const Badge = Icon as typeof UserRound;
              return (
                <article key={String(title)}>
                  <Badge />
                  <h3>{String(title)}</h3>
                  <p>{String(details)}</p>
                </article>
              );
            })}
          </div>
        </section>
        <section id="questions" className="sf-section sf-width">
          <h2>Common questions</h2>
          <details>
            <summary>How do I join an existing team?</summary>Sign in with the address your teammate
            invited. The invitation appears in Workspaces.
          </details>
          <details>
            <summary>Can I work with more than one business?</summary>Yes. Open Workspaces to switch
            between teams. Each has its own members and access permissions.
          </details>
          <details>
            <summary>Can I use the AI inbox yet?</summary>The chat above is an interactive example.
            Account setup, team invitations and workspace management are available now.
          </details>
        </section>
      </main>
    </div>
  );
}
