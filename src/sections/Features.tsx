import { useRef } from 'react';
import { motion, useInView } from 'framer-motion';
import { TrendingUp, Zap, Shield, BarChart3, Brain, Clock } from 'lucide-react';
import MetallicSphere from '../components/MetallicSphere';

const features = [
  {
    icon: TrendingUp,
    sphereColor: '#00F0FF',
    title: 'Predictive LTV',
    description: 'See the future value of every click. Our neural networks analyze 200+ behavioral signals to predict customer lifetime value with 94% accuracy.',
    stat: '94%',
    statLabel: 'Accuracy',
  },
  {
    icon: Zap,
    sphereColor: '#BFFF00',
    title: 'Auto-Optimize',
    description: 'Deploy winning variants instantly. The AI continuously tests pricing, copy, and layouts—automatically rolling out winners to maximize revenue.',
    stat: '23%',
    statLabel: 'Avg. Lift',
  },
  {
    icon: Shield,
    sphereColor: '#FF0055',
    title: 'Anomaly Shield',
    description: 'Detect and kill threats in real-time. Unusual conversion drops, bot traffic, and fraud patterns are identified and neutralized within seconds.',
    stat: '<3s',
    statLabel: 'Detection',
  },
];

const subFeatures = [
  {
    icon: Brain,
    title: 'Natural Language Queries',
    description: 'Ask questions like "Why did churn spike last Tuesday?" and get instant AI-generated analysis with visualizations.',
  },
  {
    icon: BarChart3,
    title: 'Funnel Intelligence',
    description: 'Auto-discover drop-off points in your conversion funnel. Get specific, actionable recommendations to fix leaks.',
  },
  {
    icon: Clock,
    title: 'Real-time Streaming',
    description: 'Process millions of events per second. See changes as they happen, not hours later.',
  },
];

export default function Features() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const isInView = useInView(sectionRef, { once: true, margin: '-100px' });

  return (
    <section id="platform" ref={sectionRef} className="relative py-32 bg-canvas">
      {/* Subtle grid background */}
      <div
        className="absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage: `linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)`,
          backgroundSize: '60px 60px',
        }}
      />

      <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-12">
        {/* Section Header */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="text-center mb-24"
        >
          <span className="inline-block text-neon text-xs uppercase tracking-[0.2em] mb-4 font-mono">
            Core Capabilities
          </span>
          <h2
            className="font-display font-medium text-text-primary mb-6"
            style={{ fontSize: 'clamp(32px, 4vw, 48px)' }}
          >
            Three Pillars of Intelligence
          </h2>
          <p className="text-text-secondary text-lg max-w-2xl mx-auto">
            Each module works in isolation or as a unified system. Start with one,
            expand when you are ready.
          </p>
        </motion.div>

        {/* Main Feature Grid */}
        <div className="grid md:grid-cols-3 gap-8 mb-32">
          {features.map((feature, index) => (
            <motion.div
              key={feature.title}
              initial={{ opacity: 0, y: 40 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{
                duration: 0.8,
                delay: index * 0.15,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="group relative"
            >
              <div className="relative glass rounded-2xl p-8 h-full border border-border-subtle hover:border-white/20 transition-all duration-500 hover:-translate-y-1">
                {/* Sphere */}
                <div className="mb-6">
                  <MetallicSphere color={feature.sphereColor} />
                </div>

                {/* Icon badge */}
                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center mb-6"
                  style={{ backgroundColor: `${feature.sphereColor}15` }}
                >
                  <feature.icon size={24} style={{ color: feature.sphereColor }} />
                </div>

                <h3 className="font-display text-xl text-text-primary mb-3">{feature.title}</h3>
                <p className="text-text-secondary text-sm leading-relaxed mb-6">
                  {feature.description}
                </p>

                {/* Stat */}
                <div className="pt-6 border-t border-border-subtle">
                  <span className="font-display text-3xl font-bold" style={{ color: feature.sphereColor }}>
                    {feature.stat}
                  </span>
                  <span className="text-text-secondary text-sm ml-2">{feature.statLabel}</span>
                </div>

                {/* Hover glow */}
                <div
                  className="absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
                  style={{
                    boxShadow: `0 0 40px ${feature.sphereColor}10, inset 0 0 40px ${feature.sphereColor}05`,
                  }}
                />
              </div>
            </motion.div>
          ))}
        </div>

        {/* Sub Features */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.8, delay: 0.5 }}
          className="text-center mb-16"
        >
          <h3 className="font-display text-2xl text-text-primary mb-4">
            Everything Else You Need
          </h3>
          <p className="text-text-secondary">
            Built for teams that move fast and think big.
          </p>
        </motion.div>

        <div className="grid md:grid-cols-3 gap-6">
          {subFeatures.map((sub, index) => (
            <motion.div
              key={sub.title}
              initial={{ opacity: 0, y: 30 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.6, delay: 0.6 + index * 0.1 }}
              className="glass rounded-xl p-6 border border-border-subtle hover:border-neon/30 transition-all duration-300 group"
            >
              <div className="w-10 h-10 rounded-lg bg-neon/10 flex items-center justify-center mb-4 group-hover:bg-neon/20 transition-colors">
                <sub.icon size={20} className="text-neon" />
              </div>
              <h4 className="font-display text-lg text-text-primary mb-2">{sub.title}</h4>
              <p className="text-text-secondary text-sm leading-relaxed">{sub.description}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
