import { Link, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight, BriefcaseBusiness, ChevronRight, FileText, LayoutDashboard, Sparkles, Target, TrendingUp } from 'lucide-react'
import Brand from '../components/Brand'

const currentYear = new Date().getFullYear()

export default function Landing() {
  const location = useLocation()
  const authState = { backgroundLocation: location }

  return <div className="landing">
    <header className="landing-nav">
      <Brand />
      <nav aria-label="Main navigation">
        <a href="#how-it-works">How it works</a>
        <a href="#features">What you get</a>
        <a href="#stories">Why Jobnexa</a>
      </nav>
      <div className="landing-actions">
        <Link className="landing-login" to="/login" state={authState}>Log in</Link>
        <Link className="button button-primary landing-cta" to="/register" state={authState}>Create your account <ArrowRight size={15} /></Link>
      </div>
    </header>

    <main>
      <section className="landing-hero">
        <div className="hero-glow" />
        <div className="hero-copy">
          <span className="hero-badge"><span className="hero-badge-dot" /> YOUR CAREER, IN ONE CLEARER PLACE</span>
          <h1>A clearer next step for your career.</h1>
          <p className="hero-description">Bring your resume, skills, goals, and job search together in one workspace. Explore current remote listings and keep track of the steps you choose to take.</p>
          <div className="hero-buttons">
            <Link className="button button-primary hero-button" to="/register" state={authState}>Get started for free <ArrowRight size={16} /></Link>
            <a className="hero-watch" href="#how-it-works"><span className="play-icon">↓</span> See how it works</a>
          </div>
          <div className="hero-proof" aria-label="Career tools included">
            <span><FileText size={15} /> Resume tools</span>
            <span><BriefcaseBusiness size={15} /> Current listings</span>
            <span><Target size={15} /> Career roadmap</span>
          </div>
        </div>

        <div className="hero-visual" aria-label="Illustrative preview of the Jobnexa career workspace">
          <div className="workspace-preview">
            <div className="workspace-preview-top">
              <span className="preview-brand-mark"><Sparkles size={15} /></span>
              <b>jobnexa</b>
              <div className="preview-window-actions" aria-hidden="true"><i /><i /><i /></div>
            </div>
            <div className="workspace-preview-body">
              <aside className="preview-sidebar" aria-hidden="true">
                <span className="preview-nav preview-nav-active"><LayoutDashboard size={14} /> Overview</span>
                <span className="preview-nav"><FileText size={14} /> Resume</span>
                <span className="preview-nav"><BriefcaseBusiness size={14} /> Opportunities</span>
                <span className="preview-nav"><Target size={14} /> Skills & plan</span>
              </aside>
              <div className="preview-main">
                <div className="preview-heading">
                  <span className="eyebrow">YOUR CAREER WORKSPACE</span>
                  <h3>A clearer way forward</h3>
                  <p>Your experience, opportunities, and next steps together.</p>
                </div>
                <div className="preview-module-grid">
                  <PreviewModule icon={FileText} title="Resume" description="Review your experience" />
                  <PreviewModule icon={Target} title="Skills & roadmap" description="Plan your next step" />
                  <PreviewModule icon={BriefcaseBusiness} title="Current listings" description="Explore remote roles" />
                </div>
                <div className="preview-next-step">
                  <span className="preview-next-icon"><Sparkles size={16} /></span>
                  <div><b>Start with what matters to you</b><small>Add a role, goal, or skill to explore.</small></div>
                  <ChevronRight size={16} />
                </div>
                <div className="preview-feed-note"><span className="preview-feed-dot" /> Job listings link to their Jobicy source</div>
              </div>
            </div>
          </div>
          <p className="preview-caption">A preview of the workspace. Your account is yours to shape.</p>
        </div>
        <div className="hero-bottom-note"><span className="note-line" /><span>CAREER TOOLS · CURRENT JOBS · YOUR NEXT STEPS</span><span className="note-line" /></div>
      </section>

      <section className="brand-strip" aria-label="Jobnexa tools">
        <span>ONE WORKSPACE FOR</span>
        <b>Resume insights</b><i />
        <b>Current job listings</b><i />
        <b>Skills & roadmap</b><i />
        <b>Career progress</b>
      </section>

      <section className="landing-features" id="features">
        <div className="section-intro">
          <span className="eyebrow">TOOLS FOR THE WAY FORWARD</span>
          <h2>A practical place to plan what comes next.</h2>
          <p>Keep your career details and next steps together, so it’s easier to see what you can do from here.</p>
        </div>
        <div className="feature-cards">
          <FeatureCard icon={FileText} number="01" title="Understand your experience" description="Keep your resume, profile, and skills together. Review what you have and make your career details easier to use." tone="violet" />
          <FeatureCard icon={BriefcaseBusiness} number="02" title="Explore current opportunities" description="Browse remote listings from Jobicy, filter by role and skills, and follow each opportunity to its source." tone="blue" />
          <FeatureCard icon={TrendingUp} number="03" title="Make a plan you can follow" description="Turn your goals into practical skills and roadmap steps, then keep track of your progress in one workspace." tone="peach" />
        </div>
      </section>

      <section className="how-section" id="how-it-works">
        <div className="how-copy">
          <span className="eyebrow">A GOOD PLACE TO BEGIN</span>
          <h2>Start where you are.<br />Move at your pace.</h2>
          <p>No perfect resume or finished plan required. Add what you know today and build from there.</p>
          <Link className="button button-white" to="/register" state={authState}>Create your workspace <ArrowRight size={15} /></Link>
        </div>
        <div className="how-steps">
          <HowStep n="01" title="Add your career basics." copy="Start with a profile, your skills, or a resume when you’re ready." />
          <HowStep n="02" title="Explore current listings." copy="Search remote opportunities and visit the original Jobicy listing for details." />
          <HowStep n="03" title="Choose your next step." copy="Build a roadmap, update your skills, and keep your progress in one place." />
        </div>
      </section>

      <section className="closing-section" id="stories">
        <div className="closing-spark"><Sparkles size={23} /></div>
        <span className="eyebrow">YOUR NEXT STEP STARTS HERE</span>
        <h2>A little more clarity.<br /><span>One step at a time.</span></h2>
        <p>Set up your workspace and shape it around the career you want.</p>
        <Link className="button button-primary hero-button" to="/register" state={authState}>Create your free account <ArrowRight size={16} /></Link>
        <small>Free to start. Build your plan at your own pace.</small>
      </section>
    </main>

    <footer className="landing-footer">
      <Brand />
      <span>Your Career. Your Next Opportunity.</span>
      <div>
        <Link to="/login" state={authState}>Log in</Link>
        <a href="mailto:hello@jobnexa.ai">Contact</a>
      </div>
      <span>© {currentYear} Jobnexa AI</span>
    </footer>
  </div>
}

function FeatureCard({ icon: Icon, number, title, description, tone }) {
  return <motion.article whileHover={{ y: -3 }} transition={{ duration: 0.18 }} className="feature-card">
    <div className={`feature-icon feature-icon-${tone}`}><Icon size={18} /></div>
    <span className="feature-number">{number}</span>
    <h3>{title}</h3>
    <p>{description}</p>
    <span className="feature-arrow"><ArrowRight size={16} /></span>
  </motion.article>
}

function PreviewModule({ icon: Icon, title, description }) {
  return <div className="preview-module">
    <span className="preview-module-icon"><Icon size={16} /></span>
    <span><b>{title}</b><small>{description}</small></span>
    <ChevronRight size={14} />
  </div>
}

function HowStep({ n, title, copy }) {
  return <div className="how-step">
    <span>{n}</span>
    <div><h3>{title}</h3><p>{copy}</p></div>
  </div>
}
