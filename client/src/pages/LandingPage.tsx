import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  AnimatePresence,
  motion,
  useInView,
  useReducedMotion,
  useScroll,
  useTransform,
  useMotionValueEvent,
} from "framer-motion";
import {
  ArrowUpRight,
  ArrowRight,
  CheckCheck,
  Plus,
  Sparkles,
  Zap,
  Users,
  Smile,
  Bell,
  GitFork as Github,
  Code2,
  Send,
  Menu,
  X,
} from "lucide-react";
import "./LandingPage.css";

const stages = [
  {
    title: "Connect instantly.",
    detail:
      "A familiar name. A new possibility. Send an invitation and turn a hello into a conversation.",
    label: "Find your people",
    messages: [
      ["Rizwan", "Hey Arbaz, let’s build something together."],
      ["You", "Request accepted. Let’s do it!"],
    ],
  },
  {
    title: "Stay in the moment.",
    detail:
      "Messages, presence and read receipts move with your conversation. Less waiting. More talking.",
    label: "Conversations in real time",
    messages: [
      ["Rizwan", "Got a minute for a quick idea?"],
      ["You", "Always. What are we building?"],
      ["Rizwan", "Something we’ll actually want to use."],
    ],
  },
  {
    title: "A little intelligence.\nA lot of personality.",
    detail:
      "Mention @AetherBot to get a fresh perspective, untangle a problem or give your next idea a head start.",
    label: "Bring AI into the conversation",
    messages: [
      ["You", "@AetherBot help us name our weekend project"],
      [
        "AetherBot",
        "How about SideQuest? Small project, main-character energy. ✨",
      ],
    ],
  },
  {
    title: "Say it your way.",
    detail:
      "Find the right emoji, react to a great idea and let your personality do the talking.",
    label: "Express yourself",
    messages: [
      ["Rizwan", "The first version is live!"],
      ["You", "That deserves a celebration 🎉 🚀"],
      ["Rizwan", "And a very large coffee. ☕"],
    ],
  },
  {
    title: "Better, together.",
    detail:
      "Bring your people into one space. Plan, create and keep the whole group in the conversation.",
    label: "Make room for everyone",
    messages: [
      ["Maya", "Design is ready. Who’s on the demo?"],
      ["Rizwan", "I’ll take it from here."],
      ["AetherBot", "Teamwork unlocked. I’ll bring the talking points. 💙"],
    ],
  },
];
const prompts = [
  {
    name: "Plan a weekend trip",
    question: "Plan a relaxed weekend in Jaipur.",
    answer:
      "Start with sunrise at Nahargarh, explore the old city, then let a good thali set the pace. Sunday? Hawa Mahal, a café stop and absolutely no spreadsheet-level scheduling. 🌅",
  },
  {
    name: "Explain a coding concept",
    question: "Explain React state like we’re friends.",
    answer:
      "State is your component’s memory. Update it and React redraws the screen to match. Think of a playlist: changing the current track changes what you hear, without rebuilding the whole music app. 🎧",
  },
  {
    name: "Brainstorm project ideas",
    question: "Give us a fun weekend project idea.",
    answer:
      "Build a tiny ‘what should we cook?’ app. Everyone adds what’s in their fridge, and the group picks dinner. Start with ingredient voting. Save the robot chef for version two. 🍳",
  },
  {
    name: "Roast my friend",
    question: "Give my friend a lighthearted coding roast.",
    answer:
      "Your friend writes TODO comments with the confidence of someone who has already booked next year’s vacation. The code is patient. The deadline isn’t. 😂",
  },
  {
    name: "Chat in Hinglish",
    question: "Bhai, hum dono mein zyada pagal kaun hai?",
    answer:
      "Bhai tum dono competition mein ho, winner decide karna mushkil hai 😂 Ek idea deta hai, doosra usko production mein daal deta hai. Perfect team!",
  },
];
function Reveal({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: reduced ? 0 : 26 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.65 }}
    >
      {children}
    </motion.div>
  );
}
function Brand() {
  return (
    <span className="lp-brand">
      <span className="lp-logo">
        <Zap size={18} fill="currentColor" />
      </span>
      AetherChat<span className="lp-brand-dot">.</span>
    </span>
  );
}
function CTA({
  children = "Start a conversation",
  secondary = false,
}: {
  children?: ReactNode;
  secondary?: boolean;
}) {
  return (
    <motion.div whileHover={{ y: -3 }} whileTap={{ scale: 0.97 }}>
      <Link
        className={secondary ? "lp-button secondary" : "lp-button"}
        to="/register"
      >
        {children}
        <ArrowUpRight size={17} />
      </Link>
    </motion.div>
  );
}
function Typing() {
  return (
    <span className="lp-typing" aria-label="Typing">
      <i />
      <i />
      <i />
    </span>
  );
}
function Preview({
  stage = 1,
  compact = false,
}: {
  stage?: number;
  compact?: boolean;
}) {
  return (
    <div className={"lp-preview " + (compact ? "compact" : "")}>
      <div className="lp-windowbar">
        <span>
          <i />
          <i />
          <i />
        </span>
        <small>
          AetherChat / {stage === 4 ? "The creative corner" : "Your workspace"}
        </small>
        <span className="lp-live">Live demo</span>
      </div>
      <div className="lp-app">
        {!compact && (
          <aside className="lp-app-sidebar">
            <Brand />
            <div className="lp-search">
              Find a conversation <span>⌘ K</span>
            </div>
            <small>YOUR CONVERSATIONS</small>
            {["Rizwan", "The creative corner", "AetherBot"].map((name, i) => (
              <div
                className={
                  "lp-contact " +
                  (i === (stage === 4 ? 1 : 0) ? "selected" : "")
                }
                key={name}
              >
                <span className={"lp-avatar a" + i}>
                  {i === 2 ? <Sparkles size={16} /> : name[0]}
                </span>
                <span>
                  {name}
                  <small>
                    {i === 2
                      ? "A fresh perspective"
                      : i === 1
                        ? "Let’s make it happen"
                        : "Online now"}
                  </small>
                </span>
                {i === 0 && <b className="lp-count">1</b>}
              </div>
            ))}
            <div className="lp-sidebar-bottom">
              <span className="lp-avatar">A</span>Arbaz{" "}
              <span className="lp-online" />
            </div>
          </aside>
        )}
        <div className="lp-chat">
          <header>
            <span className="lp-avatar">
              {stage === 4 ? <Users size={19} /> : "R"}
            </span>
            <div>
              <strong>{stage === 4 ? "The creative corner" : "Rizwan"}</strong>
              <small>
                <span className="lp-online" />{" "}
                {stage === 4 ? "3 people, one big idea" : "Online now"}
              </small>
            </div>
            <span className="lp-chat-more">•••</span>
          </header>
          <div className="lp-messages">
            <span className="lp-today">Today</span>
            {stage === 0 && (
              <motion.div
                className="lp-invite"
                initial={{ scale: 0.9 }}
                animate={{ scale: 1 }}
              >
                <Bell size={17} />
                <span>
                  Rizwan wants to connect
                  <strong>
                    Invitation accepted <CheckCheck size={13} />
                  </strong>
                </span>
              </motion.div>
            )}
            <AnimatePresence mode="wait">
              <motion.div
                key={stage}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.3 }}
              >
                {stages[stage].messages.map(([name, text], i) => (
                  <motion.div
                    className={
                      "lp-message " +
                      (name === "You" ? "mine" : "") +
                      (name === "AetherBot" ? " bot" : "")
                    }
                    key={text}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.18 }}
                  >
                    <small>
                      {name === "AetherBot" && <Sparkles size={11} />}
                      {name}
                    </small>
                    <p>
                      {text
                        .split(/(@AetherBot)/)
                        .map((part, n) =>
                          part === "@AetherBot" ? (
                            <mark key={n}>{part}</mark>
                          ) : (
                            part
                          ),
                        )}
                    </p>
                    <span className="lp-message-time">
                      Just now {name === "You" && <CheckCheck size={13} />}
                    </span>
                  </motion.div>
                ))}
              </motion.div>
            </AnimatePresence>
            {stage === 3 ? (
              <div className="lp-reactions">💙 2 &nbsp; 🎉 3 &nbsp; 🚀 2</div>
            ) : (
              <div className="lp-typing-row">
                <Typing />
                <small>{stage === 2 ? "AetherBot" : "Rizwan"} is typing</small>
              </div>
            )}
          </div>
          <div className="lp-compose">
            <Plus size={16} />
            <span>Message your people…</span>
            <Smile size={17} />
            <span className="lp-send">
              <Send size={14} />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
function ScrollShowcase() {
  const ref = useRef<HTMLDivElement>(null);
  const [mobile, setMobile] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(max-width: 700px)").matches,
  );
  useEffect(() => {
    const query = window.matchMedia("(max-width: 700px)");
    const update = () => setMobile(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: [mobile ? "start 65px" : "start start", "end end"],
  });
  const [stage, setStage] = useState(0);
  const scale = useTransform(
    scrollYProgress,
    [0, 0.12, 0.88, 1],
    [0.94, 1, 1, 0.97],
  );
  useMotionValueEvent(scrollYProgress, "change", (value) =>
    setStage(Math.max(0, Math.min(stages.length - 1, Math.floor(value * stages.length)))),
  );
  return (
    <section id="experience" className="lp-story">
      <div className="lp-story-desktop" ref={ref}>
        <div className="lp-story-sticky">
          <div className="lp-story-copy">
            <p className="lp-eyebrow">BUILT FOR THE WAY YOU CONNECT</p>
            <AnimatePresence mode="wait">
              <motion.div
                key={stage}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
              >
                <span className="lp-stage-label">{stages[stage].label}</span>
                <h2>{stages[stage].title}</h2>
                <p>{stages[stage].detail}</p>
              </motion.div>
            </AnimatePresence>
            <div
              className="lp-stage-track"
              aria-label={"Showcase stage " + (stage + 1) + " of 5"}
            >
              {stages.map((item, i) => (
                <span
                  key={item.label}
                  className={i === stage ? "active" : ""}
                />
              ))}
            </div>
          </div>
          <motion.div style={{ scale }} className="lp-story-visual">
            <Preview stage={stage} compact />
          </motion.div>
        </div>
      </div>
      <div className="lp-story-mobile">
        {stages.map((item, i) => (
          <Reveal key={item.label}>
            <p className="lp-eyebrow">{item.label}</p>
            <h2>{item.title}</h2>
            <p>{item.detail}</p>
            <Preview stage={i} compact />
          </Reveal>
        ))}
      </div>
    </section>
  );
}
function Playground() {
  const [chosen, setChosen] = useState(0);
  const [count, setCount] = useState(prompts[0].answer.length);
  const [running, setRunning] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const visible = useInView(ref);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!running || !visible) return;
    const timer = setTimeout(
      () => {
        if (reduced || count >= prompts[chosen].answer.length) {
          setCount(prompts[chosen].answer.length);
          setRunning(false);
        } else setCount((n) => n + 3);
      },
      count === 0 ? 650 : 25,
    );
    return () => clearTimeout(timer);
  }, [running, visible, count, chosen, reduced]);
  return (
    <section id="playground" className="lp-section lp-playground" ref={ref}>
      <Reveal>
        <p className="lp-eyebrow">MEET YOUR CONVERSATION’S PLUS ONE</p>
        <h2>
          One mention.
          <br />
          <span>Endless possibilities.</span>
        </h2>
        <p>
          Bring intelligence, creativity and a little personality into every
          conversation.
        </p>
      </Reveal>
      <Reveal className="lp-play-layout">
        <div className="lp-prompts">
          <span className="lp-demo-label">
            <Sparkles size={13} /> Interactive product demo
          </span>
          {prompts.map((prompt, i) => (
            <button
              key={prompt.name}
              aria-pressed={chosen === i}
              onClick={() => {
                setChosen(i);
                setCount(0);
                setRunning(true);
              }}
              className={chosen === i ? "active" : ""}
            >
              {prompt.name}
              <ArrowUpRight size={16} />
            </button>
          ))}
          <small>Prewritten responses. A little taste of AetherBot.</small>
        </div>
        <div className="lp-demo-chat">
          <div className="lp-bot-header">
            <span
              className={
                "lp-avatar bot-avatar " + (running ? "generating" : "")
              }
            >
              <Sparkles size={22} />
            </span>
            <div>
              <strong>AetherBot</strong>
              <small>A fresh perspective, one mention away</small>
            </div>
          </div>
          <AnimatePresence mode="wait">
            <motion.div
              key={chosen}
              initial={{ opacity: 0, x: 15 }}
              animate={{ opacity: 1, x: 0 }}
              className="lp-demo-question"
            >
              <mark>@AetherBot</mark> {prompts[chosen].question}
            </motion.div>
          </AnimatePresence>
          <div className="lp-demo-answer" aria-busy={running}>
            {running && count === 0 ? (
              <Typing />
            ) : (
              <p>
                {prompts[chosen].answer.slice(0, count)}
                {running && <span className="lp-caret" />}
              </p>
            )}
          </div>
          <span className="lp-sr-only" role="status">
            {running
              ? "AetherBot is composing a demo reply"
              : prompts[chosen].answer}
          </span>
          {!running && (
            <motion.div
              initial={{ scale: 0.8 }}
              animate={{ scale: 1 }}
              className="lp-reactions"
            >
              ✨ &nbsp; 💙 &nbsp; That’s the idea.
            </motion.div>
          )}
        </div>
      </Reveal>
    </section>
  );
}
const floaters = [
  ["New connection", "Maya accepted your invitation", "top-left"],
  ["Rizwan", "This is the one. Let’s ship it. 🚀", "top-right"],
  ["The creative corner", "3 people bringing an idea to life", "bottom-left"],
  ["AetherBot", "Good ideas deserve good company. ✨", "bottom-right"],
];
export default function LandingPage() {
  const [menu, setMenu] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) =>
          entry.target.classList.toggle("lp-visible", entry.isIntersecting),
        ),
      { rootMargin: "60px" },
    );
    root.current
      ?.querySelectorAll(".lp-continuous")
      .forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);
  return (
    <div className="lp" ref={root}>
      <a className="lp-skip" href="#main">
        Skip to content
      </a>
      <nav className="lp-nav">
        <Link to="/" aria-label="AetherChat home">
          <Brand />
        </Link>
        <div className={"lp-nav-links " + (menu ? "open" : "")}>
          {[
            ["Features", "#features"],
            ["Experience", "#experience"],
            ["AetherBot", "#playground"],
          ].map(([label, href]) => (
            <a key={label} href={href} onClick={() => setMenu(false)}>
              {label}
            </a>
          ))}
        </div>
        <div className="lp-nav-actions">
          <Link to="/login">Log in</Link>
          <Link to="/register" className="lp-nav-cta">
            Get started <ArrowUpRight size={14} />
          </Link>
          <button
            className="lp-menu"
            aria-label={menu ? "Close navigation" : "Open navigation"}
            aria-expanded={menu}
            onClick={() => setMenu((v) => !v)}
          >
            {menu ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </nav>
      <main id="main">
        <section className="lp-hero lp-continuous">
          <div className="lp-hero-grid" />
          <div className="lp-orb" />
          <Reveal className="lp-hero-copy">
            <a className="lp-pill" href="#playground">
              <Sparkles size={13} /> A little AI. A lot more possibility.{" "}
              <ArrowRight size={13} />
            </a>
            <h1>
              Good conversations.
              <br />
              <span>Great connections.</span>
            </h1>
            <p>
              Your people. Your ideas. Your next big thing.
              <br />A real-time space to connect, create and think together.
            </p>
            <div className="lp-cta-row">
              <CTA>Find your conversation</CTA>
              <a className="lp-text-link" href="#experience">
                Explore the experience <ArrowRight size={16} />
              </a>
            </div>
          </Reveal>
          <Reveal className="lp-hero-preview">
            <div className="lp-preview-halo" />
            <Preview />
            <div className="lp-hero-note">
              <span className="lp-online" /> A place for the conversation to
              keep going.
            </div>
          </Reveal>
        </section>
        <section id="features" className="lp-section">
          <Reveal>
            <p className="lp-eyebrow">LESS FRICTION. MORE CONNECTION.</p>
            <h2>
              Everything a conversation
              <br />
              could grow into.
            </h2>
            <p>From a quick hello to your next shared obsession.</p>
          </Reveal>
          <div className="lp-bento">
            <Reveal className="lp-card lp-card-wide">
              <Zap className="lp-feature-icon" />
              <h3>Keep up with the moment.</h3>
              <p>
                Real-time messages, typing indicators and read receipts keep you
                in sync.
              </p>
              <div className="lp-mini-messages">
                <span>Have an idea?</span>
                <span>
                  I’m listening. <CheckCheck size={14} />
                </span>
              </div>
            </Reveal>
            <Reveal className="lp-card lp-card-ai">
              <Sparkles className="lp-feature-icon" />
              <h3>
                Your group’s new
                <br />
                idea person.
              </h3>
              <p>
                AetherBot joins in when you need a hand, a spark or a second
                opinion.
              </p>
              <span className="lp-mention">@AetherBot</span>
            </Reveal>
            <Reveal className="lp-card">
              <Users className="lp-feature-icon" />
              <h3>Find your circle.</h3>
              <p>
                Turn a connection into a conversation. Bring everyone together
                in groups.
              </p>
              <div className="lp-avatar-stack">
                {["A", "R", "M", "✦"].map((x, i) => (
                  <span className={"lp-avatar a" + i} key={x}>
                    {x}
                  </span>
                ))}
              </div>
            </Reveal>
            <Reveal className="lp-card">
              <Smile className="lp-feature-icon" />
              <h3>A little more you.</h3>
              <p>Emojis and reactions for all the things words almost say.</p>
              <div className="lp-big-emojis">💙 ✨ 🙌</div>
            </Reveal>
            <Reveal className="lp-card">
              <CheckCheck className="lp-feature-icon" />
              <h3>Pick up the thread.</h3>
              <p>
                Saved history, replies and message edits keep the context close.
              </p>
              <div className="lp-thread">
                <span />
                That idea from yesterday? Still here.
              </div>
            </Reveal>
          </div>
        </section>
        <ScrollShowcase />
        <section className="lp-section lp-bot-intro">
          <Reveal className="lp-bot-symbol">
            <div className="lp-orbit-ring" />
            <div className="lp-orbit-ring second" />
            <Sparkles size={65} strokeWidth={1} />
          </Reveal>
          <Reveal>
            <p className="lp-eyebrow">AETHERBOT, RIGHT IN THE CHAT</p>
            <h2>
              Smart enough to help.
              <br />
              <span>Human enough to vibe.</span>
            </h2>
            <p>
              Untangle a tricky concept. Find a name for your next project. Or
              just add a little wit to the group chat.
            </p>
            <p>English, Hindi, Hinglish. Your conversation sets the tone.</p>
            <a className="lp-text-link" href="#playground">
              Get to know AetherBot <ArrowRight size={16} />
            </a>
          </Reveal>
        </section>
        <Playground />
        <section className="lp-section lp-cinema lp-continuous">
          <Reveal>
            <p className="lp-eyebrow">YOUR WORLD, IN CONVERSATION</p>
            <h2>
              More than messages.
              <br />
              <span>Real connections.</span>
            </h2>
            <p>
              Every hello, bright idea and perfectly timed reaction.
              <br />
              Together in one space.
            </p>
          </Reveal>
          <div className="lp-cinema-scene">
            <div className="lp-cinema-orbit" />
            <Reveal className="lp-cinema-center">
              <Preview stage={4} compact />
            </Reveal>
            {floaters.map(([title, body, position], i) => (
              <motion.div
                key={title}
                className={"lp-floating " + position}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.12 }}
              >
                <div>
                  <span className="lp-online" />
                  <strong>{title}</strong>
                </div>
                <p>{body}</p>
              </motion.div>
            ))}
            <span className="lp-floating lp-floating-reaction">
              💙 &nbsp; 🙌 &nbsp; ✨
            </span>
          </div>
        </section>
        <section className="lp-section lp-how">
          <Reveal>
            <p className="lp-eyebrow">FROM HELLO TO WHAT’S NEXT</p>
            <h2>Make yourself at home.</h2>
          </Reveal>
          <div className="lp-steps">
            {[
              [
                Users,
                "Find your people",
                "Create an account and invite someone into your world.",
              ],
              [
                Send,
                "Start the conversation",
                "Send a message, create a group and share what’s on your mind.",
              ],
              [
                Sparkles,
                "Make room for possibility",
                "Bring in AetherBot. Follow an idea. See where the conversation goes.",
              ],
            ].map(([Icon, title, detail]) => {
              const StepIcon = Icon as typeof Users;
              return (
                <Reveal key={String(title)}>
                  <StepIcon size={25} />
                  <h3>{String(title)}</h3>
                  <p>{String(detail)}</p>
                </Reveal>
              );
            })}
          </div>
        </section>
        <section
          className="lp-tech lp-continuous"
          aria-label="Built with React, TypeScript, Node.js, PostgreSQL, Prisma, Vercel and Gemini"
        >
          <p className="lp-eyebrow">THOUGHTFULLY BUILT. READY TO CONNECT.</p>
          <div className="lp-marquee">
            {[0, 1].map((n) => (
              <div key={n} aria-hidden={n === 1}>
                {[
                  "React",
                  "TypeScript",
                  "Node.js",
                  "PostgreSQL",
                  "Prisma",
                  "Vercel",
                  "Gemini",
                ].map((name) => (
                  <span key={name}>
                    <Code2 size={20} />
                    {name}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </section>
        <section className="lp-final lp-continuous">
          <div className="lp-final-glow" />
          <span className="lp-final-bubble left">Hey. Got a minute? 👋</span>
          <span className="lp-final-bubble right">
            For a great idea? Always. ✨
          </span>
          <Reveal>
            <span className="lp-logo">
              <Zap fill="currentColor" />
            </span>
            <h2>
              Every great connection
              <br />
              starts with a conversation.
            </h2>
            <p>Make the first move. See what happens next.</p>
            <CTA>Start your conversation</CTA>
          </Reveal>
        </section>
      </main>
      <footer className="lp-footer">
        <div>
          <Link to="/">
            <Brand />
          </Link>
          <p>A little closer. A little more connected.</p>
        </div>
        <div>
          <a href="#features">Features</a>
          <a href="#playground">Try the demo</a>
          <Link to="/login">Sign in</Link>
        </div>
        <div>
          <span>Built by Arbaz Ansari</span>
          <a
            href="https://github.com/ArbazWizard01"
            target="_blank"
            rel="noreferrer"
          >
            <Github size={16} /> GitHub <ArrowUpRight size={12} />
          </a>
          <a
            href="https://github.com/ArbazWizard01/AetherChat"
            target="_blank"
            rel="noreferrer"
          >
            View the source <ArrowUpRight size={12} />
          </a>
        </div>
        <small>© {new Date().getFullYear()} AetherChat</small>
      </footer>
    </div>
  );
}
