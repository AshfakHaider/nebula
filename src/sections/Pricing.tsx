import { useRef, useState } from 'react';
import { motion, useInView } from 'framer-motion';
import { Check, Sparkles, Building2, Rocket } from 'lucide-react';
import { Link } from 'react-router-dom';

const plans = [
  {
    name: 'Starter',
    icon: Sparkles,
    price: { monthly: 49, annually: 39 },
    description: 'Perfect for indie hackers and small teams getting started with AI analytics.',
    features: [
      'Up to 10K events/month',
      '2 Data sources',
      'Basic LTV predictions',
      '3 Active A/B tests',
      'Email support',
      '90-day data retention',
    ],
    cta: 'Start Free Trial',
    popular: false,
  },
  {
    name: 'Growth',
    icon: Rocket,
    price: { monthly: 149, annually: 119 },
    description: 'For growing teams that need serious analytics power and automation.',
    features: [
      'Up to 100K events/month',
      '10 Data sources',
      'Advanced AI predictions',
      'Unlimited A/B tests',
      'Auto-optimization engine',
      'Priority support',
      '1-year data retention',
      'Team collaboration',
    ],
    cta: 'Start Free Trial',
    popular: true,
  },
  {
    name: 'Enterprise',
    icon: Building2,
    price: { monthly: null, annually: null },
    description: 'Custom deployments for large organizations with advanced security needs.',
    features: [
      'Unlimited events',
      'Unlimited data sources',
      'Custom ML models',
      'White-label options',
      'SSO & SAML',
      'Dedicated account manager',
      'Custom data retention',
      'SLA guarantee',
      'On-premise option',
    ],
    cta: 'Contact Sales',
    popular: false,
  },
];

export default function Pricing() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const isInView = useInView(sectionRef, { once: true, margin: '-100px' });
  const [isAnnual, setIsAnnual] = useState(true);

  return (
    <section id="pricing" ref={sectionRef} className="relative py-32 bg-canvas">
      {/* Background glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-neon/5 rounded-full blur-[150px] pointer-events-none" />

      <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-12">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.8 }}
          className="text-center mb-16"
        >
          <span className="inline-block text-neon text-xs uppercase tracking-[0.2em] mb-4 font-mono">
            Pricing
          </span>
          <h2
            className="font-display font-medium text-text-primary mb-6"
            style={{ fontSize: 'clamp(32px, 4vw, 48px)' }}
          >
            Simple, Transparent Pricing
          </h2>
          <p className="text-text-secondary text-lg max-w-2xl mx-auto mb-10">
            Start free, scale as you grow. No hidden fees, no surprises.
          </p>

          {/* Billing toggle */}
          <div className="inline-flex items-center gap-4 p-1.5 rounded-full glass border border-border-subtle">
            <button
              onClick={() => setIsAnnual(true)}
              className={`px-6 py-2 rounded-full text-sm font-medium transition-all duration-300 ${
                isAnnual ? 'bg-neon text-canvas' : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Annual <span className="text-xs opacity-70">-20%</span>
            </button>
            <button
              onClick={() => setIsAnnual(false)}
              className={`px-6 py-2 rounded-full text-sm font-medium transition-all duration-300 ${
                !isAnnual ? 'bg-neon text-canvas' : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              Monthly
            </button>
          </div>
        </motion.div>

        {/* Plans Grid */}
        <div className="grid md:grid-cols-3 gap-8">
          {plans.map((plan, index) => (
            <motion.div
              key={plan.name}
              initial={{ opacity: 0, y: 40 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.8, delay: index * 0.15 }}
              className={`relative rounded-2xl p-8 ${
                plan.popular
                  ? 'bg-gradient-to-b from-neon/10 to-transparent border-2 border-neon/50'
                  : 'glass border border-border-subtle'
              }`}
            >
              {plan.popular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <span className="bg-neon text-canvas text-xs font-bold uppercase tracking-wider px-4 py-1 rounded-full">
                    Most Popular
                  </span>
                </div>
              )}

              <div className="mb-6">
                <div
                  className={`w-12 h-12 rounded-xl flex items-center justify-center mb-4 ${
                    plan.popular ? 'bg-neon/20' : 'bg-white/5'
                  }`}
                >
                  <plan.icon size={24} className={plan.popular ? 'text-neon' : 'text-text-secondary'} />
                </div>
                <h3 className="font-display text-xl text-text-primary mb-2">{plan.name}</h3>
                <p className="text-text-secondary text-sm">{plan.description}</p>
              </div>

              <div className="mb-8">
                {plan.price.monthly !== null ? (
                  <div className="flex items-baseline gap-1">
                    <span className="font-display text-4xl font-bold text-text-primary">
                      ${isAnnual ? plan.price.annually : plan.price.monthly}
                    </span>
                    <span className="text-text-secondary">/mo</span>
                  </div>
                ) : (
                  <div className="font-display text-4xl font-bold text-text-primary">Custom</div>
                )}
              </div>

              <ul className="space-y-3 mb-8">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-3 text-sm">
                    <Check size={16} className="text-neon mt-0.5 shrink-0" />
                    <span className="text-text-secondary">{feature}</span>
                  </li>
                ))}
              </ul>

              <Link
                to={plan.name === 'Enterprise'
                  ? '/login'
                  : `/login?plan=${plan.name.toLowerCase()}&interval=${isAnnual ? 'year' : 'month'}`}
                className={`block text-center py-3 px-6 rounded-full font-medium transition-all duration-300 ${
                  plan.popular
                    ? 'bg-neon text-canvas hover:scale-[0.98] hover:saturate-75'
                    : 'glass text-text-primary hover:bg-white/5'
                }`}
              >
                {plan.cta}
              </Link>
            </motion.div>
          ))}
        </div>

        {/* Trust bar */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={isInView ? { opacity: 1 } : {}}
          transition={{ delay: 0.6, duration: 1 }}
          className="mt-20 text-center"
        >
          <p className="text-text-secondary text-sm mb-8">
            Trusted by teams at leading companies worldwide
          </p>
          <div className="flex flex-wrap justify-center items-center gap-8 opacity-40">
            {['Vercel', 'Stripe', 'Notion', 'Figma', 'Linear', 'Supabase'].map((company) => (
              <span key={company} className="font-display text-lg text-text-primary tracking-tight">
                {company}
              </span>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
