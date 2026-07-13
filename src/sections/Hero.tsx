import { useRef, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { ArrowRight, Play } from 'lucide-react';
import FluidStream from '../components/FluidStream';

export default function Hero() {
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const heroRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (heroRef.current) {
        const rect = heroRef.current.getBoundingClientRect();
        setMousePos({
          x: ((e.clientX - rect.left) / rect.width - 0.5) * 30,
          y: ((e.clientY - rect.top) / rect.height - 0.5) * 30,
        });
      }
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  return (
    <section
      ref={heroRef}
      className="relative min-h-screen w-full flex items-center overflow-hidden bg-canvas"
    >
      {/* Fluid Background */}
      <div className="absolute inset-0 z-0">
        <FluidStream speed={0.2} detail={5} />
      </div>

      {/* Radial gradient behind text */}
      <div
        className="absolute z-[1] pointer-events-none"
        style={{
          left: '20%',
          top: '50%',
          transform: 'translate(-50%, -50%)',
          width: '800px',
          height: '800px',
          background: 'radial-gradient(circle, rgba(5,5,7,0.95) 0%, transparent 70%)',
        }}
      />

      {/* Content */}
      <div className="relative z-10 w-full max-w-7xl mx-auto px-6 lg:px-12 py-32">
        <div className="grid lg:grid-cols-2 gap-12 items-center">
          {/* Text Content */}
          <motion.div
            initial={{ opacity: 0, x: -40 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-auto"
          >
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2, duration: 0.8 }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full glass mb-8"
            >
              <span className="w-2 h-2 rounded-full bg-neon animate-pulse" />
              <span className="text-xs uppercase tracking-widest text-text-secondary">
                Now in Public Beta
              </span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3, duration: 1, ease: [0.16, 1, 0.3, 1] }}
              className="font-display font-bold text-text-primary leading-none mb-6"
              style={{ fontSize: 'clamp(48px, 7vw, 100px)' }}
            >
              Command the
              <br />
              <span className="text-gradient">Void.</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5, duration: 0.8 }}
              className="text-text-secondary text-lg leading-relaxed max-w-lg mb-10"
            >
              Unify your revenue stack. Stop switching between 14 tools. Let the algorithm
              optimize your pricing, test your pages, and predict your LTV.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.7, duration: 0.8 }}
              className="flex flex-wrap gap-4"
            >
              <Link
                to="/dashboard"
                className="group inline-flex items-center gap-2 bg-neon text-canvas font-semibold px-8 py-4 rounded-full hover:scale-[0.98] hover:saturate-75 transition-all duration-300"
              >
                Deploy Intelligence
                <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
              </Link>
              <button className="group inline-flex items-center gap-2 glass text-text-primary font-medium px-8 py-4 rounded-full hover:bg-white/5 transition-all duration-300">
                <Play size={18} className="text-neon" />
                View Documentation
              </button>
            </motion.div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1, duration: 1 }}
              className="flex items-center gap-6 mt-16"
            >
              <div className="flex -space-x-3">
                <img src="/images/avatar-1.jpg" alt="User" className="w-10 h-10 rounded-full border-2 border-canvas object-cover" />
                <img src="/images/avatar-2.jpg" alt="User" className="w-10 h-10 rounded-full border-2 border-canvas object-cover" />
                <img src="/images/avatar-3.jpg" alt="User" className="w-10 h-10 rounded-full border-2 border-canvas object-cover" />
              </div>
              <div>
                <p className="text-text-primary font-medium text-sm">Trusted by 2,000+ teams</p>
                <div className="flex items-center gap-1 mt-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <svg key={star} className="w-4 h-4 text-neon" fill="currentColor" viewBox="0 0 20 20">
                      <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                    </svg>
                  ))}
                  <span className="text-text-secondary text-xs ml-1">4.9/5</span>
                </div>
              </div>
            </motion.div>
          </motion.div>

          {/* Visual - Dashboard Image with Parallax */}
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.4, duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative hidden lg:block"
            style={{
              transform: `perspective(1000px) rotateY(${mousePos.x * 0.1}deg) rotateX(${-mousePos.y * 0.1}deg)`,
              transition: 'transform 0.3s ease-out',
            }}
          >
            <div className="relative">
              {/* Glow effect behind */}
              <div className="absolute -inset-10 bg-gradient-to-r from-neon/20 via-cyan/10 to-transparent rounded-3xl blur-3xl" />

              {/* Dashboard image */}
              <div className="relative rounded-2xl overflow-hidden border border-border-subtle glass">
                <img
                  src="/images/hero-dashboard.jpg"
                  alt="Nebula Analytics Dashboard"
                  className="w-full h-auto"
                />
                {/* Overlay gradient */}
                <div className="absolute inset-0 bg-gradient-to-t from-canvas/80 via-transparent to-transparent" />
              </div>

              {/* Floating stats card */}
              <motion.div
                animate={{ y: [0, -10, 0] }}
                transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute -bottom-6 -left-6 glass-strong rounded-xl p-4 border border-border-subtle"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-neon/20 flex items-center justify-center">
                    <svg className="w-5 h-5 text-neon" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                    </svg>
                  </div>
                  <div>
                    <p className="text-text-secondary text-xs">LTV Prediction</p>
                    <p className="text-text-primary font-display font-bold text-lg">+12.5%</p>
                  </div>
                </div>
              </motion.div>

              {/* Floating alert card */}
              <motion.div
                animate={{ y: [0, 10, 0] }}
                transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
                className="absolute -top-4 -right-4 glass-strong rounded-xl p-4 border border-border-subtle"
              >
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-neon animate-pulse" />
                  <span className="text-text-secondary text-xs font-mono">AI Optimizing...</span>
                </div>
              </motion.div>
            </div>
          </motion.div>
        </div>
      </div>

      {/* Bottom gradient fade */}
      <div className="absolute bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-canvas to-transparent z-[5]" />
    </section>
  );
}
