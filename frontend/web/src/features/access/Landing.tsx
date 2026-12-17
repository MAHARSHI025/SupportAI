import { useEffect, useState } from 'react';
import { Popup } from '../../app/Feedback';
import { Menu, Play, ArrowLeft, X } from 'lucide-react';
import { ContactRound, Inbox, TicketCheck } from 'lucide-react';
import { Link } from 'react-router';
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  CheckCheck,
  Clock3,
  Headset,
  MailCheck,
  MessagesSquare,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserRound,
  UsersRound,
  Zap,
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
  useEffect(() => {
    const timer = window.setInterval(() => set((value) => (value + 1) % examples.length), 7200);
    return () => window.clearInterval(timer);
  }, []);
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
        <div key={index} className="sf-sample" aria-live="polite">
          <div className="out sf-message sf-message-1">
            {first}
            <CheckCheck size={15} />
          </div>
          <div className="in sf-message sf-message-2">
            <span>
              <Bot size={18} />
            </span>
            <div>
              <b>Flow AI</b>
              {answer}
            </div>
          </div>
          <div className="out sf-message sf-message-3">
            {second}
            <CheckCheck size={15} />
          </div>
          <div className="handoff sf-message sf-message-4">
            <span />
            <UsersRound size={14} /> Maya joined the conversation
            <span />
          </div>
          <div className="in human sf-message sf-message-5">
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
const steps = [
  [
    Bot,
    'Answer everyday questions',
    'In the example chat, Flow AI answers a shipping question using the store’s usual delivery times.',
  ],
  [
    UsersRound,
    'Bring in a teammate',
    'When an order needs a closer look, an agent can join and read the earlier messages.',
  ],
  [
    MailCheck,
    'Track the follow-up',
    'Link the conversation to a ticket so the team can see who’s responsible and what happens next.',
  ],
] as const;
function Tour({ close, to }: { close: () => void; to: string }) {
  const [page, go] = useState(0);
  const [Icon, title, body] = steps[page]!;
  return (
    <Popup title="How it works" close={close}>
      <div className="sf-step">
        <Icon size={30} /> Step {page + 1} of {steps.length}
      </div>
      <h2>{title}</h2>
      <p>{body}</p>
      <div className="sf-actions">
        {page > 0 && (
          <button onClick={() => go(page - 1)}>
            <ArrowLeft size={16} /> Back
          </button>
        )}
        {page === steps.length - 1 ? (
          <Link className="sf-btn" to={to}>
            Get started <ArrowRight size={16} />
          </Link>
        ) : (
          <button className="sf-btn" onClick={() => go(page + 1)}>
            Next <ArrowRight size={16} />
          </button>
        )}
      </div>
    </Popup>
  );
}
export function Landing({ signed }: { signed: boolean }) {
  const [tour, show] = useState(false),
    [menu, toggle] = useState(false);
  return (
    <div className="sf-site">
      {tour && <Tour close={() => show(false)} to={signed ? '/workspaces' : '/signup'} />}

      <div className="sf-bar">
        <div className="sf-width">
          <Logo />
          <div className={'sf-links' + (menu ? ' expanded' : '')} onClick={() => toggle(false)}>
            <a href="#features">Features</a>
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
            <button
              className="sf-menu"
              aria-expanded={menu}
              aria-label="Toggle navigation"
              onClick={() => toggle(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </div>
      <main>
        <div className="sf-stage">
          <svg
            className="sf-waves"
            aria-hidden="true"
            viewBox="0 0 1440 720"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="wave">
                <stop stopColor="#aa8bff" stopOpacity="0" />
                <stop offset=".48" stopColor="#8873ff" />
                <stop offset="1" stopColor="#7758ed" />
              </linearGradient>
            </defs>
            {Array.from({ length: 48 }, (_, i) => (
              <path
                key={i}
                d={`M 0 ${605 + i * 3} C 530 ${950 - i * 6}, 690 ${30 + i * 13}, 1050 ${330 + i * 6} S 1420 ${200 - i * 5}, 1550 ${50 + i * 8}`}
                stroke="url(#wave)"
                fill="none"
                strokeWidth=".9"
              />
            ))}
          </svg>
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
                Give customers quick answers to everyday questions. When they need your team, bring
                a person into the same conversation.
              </p>
              <div className="sf-actions">
                <Link className="sf-btn" to={signed ? '/workspaces' : '/signup'}>
                  {signed ? 'Open workspace' : 'Create workspace'}
                  <ArrowRight size={18} />
                </Link>
                <button className="sf-btn secondary" onClick={() => show(true)}>
                  <Play size={16} fill="currentColor" /> How it works
                </button>
              </div>
            </div>
            <Preview />
          </section>
        </div>
        <section className="sf-section sf-width" id="features">
          <div className="sf-trust-row" aria-label="SupportFlow highlights">
            <span><Zap size={15} /> Built for modern support teams</span>
            <span><ShieldCheck size={15} /> Secure by default</span>
            <span><Clock3 size={15} /> Ready in minutes</span>
          </div>
          <h2>Everything your team needs for the next reply</h2>
          <div className="sf-columns">
            <article>
              <Inbox aria-hidden="true" />
              <h3>Shared inbox</h3>
              <p>Read incoming chats, assign conversations, and follow up from one inbox.</p>
            </article>
            <article>
              <TicketCheck aria-hidden="true" />
              <h3>Ticket tracking</h3>
              <p>Link a chat to a ticket, set its priority, and see who owns the follow-up.</p>
            </article>
            <article>
              <ContactRound aria-hidden="true" />
              <h3>Customer history</h3>
              <p>Look up a customer’s contact details and past tickets before you respond.</p>
            </article>
          </div>
        </section>
        <section className="sf-section sf-width sf-capabilities" aria-labelledby="sf-capabilities-title">
          <div className="sf-section-intro">
            <div className="sf-kicker"><Sparkles size={15} /> One calm place to help</div>
            <h2 id="sf-capabilities-title">Make every customer conversation feel effortless</h2>
            <p>SupportFlow connects the speed of AI with the judgment of your team, so customers get answers that are both fast and thoughtful.</p>
          </div>
          <div className="sf-capability-grid">
            <article className="sf-capability featured">
              <div className="sf-capability-icon"><Bot /></div>
              <span className="sf-eyebrow">01 / Automate</span>
              <h3>Resolve the simple things instantly</h3>
              <p>Give Flow AI your trusted answers and let it handle the questions that repeat, around the clock.</p>
              <div className="sf-mini-chat"><span>AI</span> “Where is my order?” <b>Answered in 4s</b></div>
            </article>
            <article className="sf-capability">
              <div className="sf-capability-icon"><SlidersHorizontal /></div>
              <span className="sf-eyebrow">02 / Collaborate</span>
              <h3>Keep your team in sync</h3>
              <p>Route conversations, share context, and hand off at exactly the right moment—without losing the thread.</p>
              <div className="sf-avatars"><span>MK</span><span>JL</span><span>AR</span><small>+ 8 teammates</small></div>
            </article>
            <article className="sf-capability">
              <div className="sf-capability-icon"><PlayCircle /></div>
              <span className="sf-eyebrow">03 / Improve</span>
              <h3>Learn from every interaction</h3>
              <p>See what customers need most and turn those patterns into better answers and a happier team.</p>
              <div className="sf-bars"><i /><i /><i /><i /><i /><i /></div>
            </article>
          </div>
        </section>
        <section className="sf-proof sf-width" aria-label="Customer proof">
          <div className="sf-proof-quote">“SupportFlow gives us the breathing room to focus on the conversations that really need a human.”</div>
          <div className="sf-proof-person"><span>JD</span><div><strong>Jordan Davis</strong><small>Customer experience lead · Northstar</small></div></div>
          <div className="sf-metrics"><div><strong>42%</strong><span>faster first replies</span></div><div><strong>3.8×</strong><span>more conversations handled</span></div><div><strong>24/7</strong><span>always-on coverage</span></div></div>
        </section>
        <section className="sf-section sf-width" id="workflow">
          <h2>Get your team started in three steps</h2>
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
            <summary>Is the chat above live?</summary>It’s a sample conversation. Choose Next
            example to see how the team handles returns and billing questions.
          </details>
          <details>
            <summary>How do I add chat to my website?</summary>
            Open the Widget tab in workspace settings, enable chat, and add your website’s origin.
            Copy the embed script into your website and use the demo to test it.
          </details>
          <details>
            <summary>Can I link a conversation to an existing ticket?</summary>
            Yes. Open Manage in the inbox conversation, search for the ticket, and save your
            changes.
          </details>
        </section>
        <section className="sf-section sf-width" aria-labelledby="sf-get-started">
          <div className="sf-home-cta">
            <div>
              <h2 id="sf-get-started">
                {signed ? 'Pick up where your team left off' : 'Set up your support workspace'}
              </h2>
              <p>
                {signed
                  ? 'Choose a workspace to open its inbox, tickets, or customer directory.'
                  : 'Create an account, verify your email, and invite your teammates when you’re ready.'}
              </p>
            </div>
            <Link className="sf-btn" to={signed ? '/workspaces' : '/signup'}>
              {signed ? 'Open workspaces' : 'Create an account'} <ArrowRight size={18} />
            </Link>
          </div>
        </section>
      </main>
      <footer className="sf-width">
        <Logo />
        <Link to="/status">
          System status <ArrowUpRight size={15} />
        </Link>
      </footer>
    </div>
  );
}
