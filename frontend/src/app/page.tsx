"use client";

import {
  Brain,
  ChevronDown,
  ChevronUp,
  Lightbulb,
  Link2,
  Network,
} from "lucide-react";
import { Inter, Poppins } from "next/font/google";
import Link from "next/link";
import { useState } from "react";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "600", "700", "800"],
  variable: "--font-poppins",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
});

export default function LandingPage() {
  const [expandedFaq, setExpandedFaq] = useState<number | null>(0);

  const stats = [
    { value: "84k", label: "DAILY USERS" },
    { value: "99.8%", label: "PRECISION" },
    { value: "24m", label: "ENTRIES" },
    { value: "∞", label: "POSSIBILITY" },
  ];

  const tools = [
    {
      icon: <Brain className="w-6 h-6" />,
      title: "Neural Summary",
      description:
        "Convert complex lecture answers into crystal-clear explanations delivered in milliseconds.",
      color: "from-pink-500 to-purple-500",
    },
    {
      icon: <Lightbulb className="w-6 h-6" />,
      title: "Quantum Quizzes",
      description:
        'Dynamic AI-powered assessments that "see" gaps in your knowledge and evolve as you learn.',
      color: "from-orange-500 to-red-500",
    },
    {
      icon: <Network className="w-6 h-6" />,
      title: "Vortex Mapping",
      description:
        "Visualize 20+ mind maps that reveal the hidden architecture of any subject.",
      color: "from-blue-500 to-indigo-500",
    },
    {
      icon: <Link2 className="w-6 h-6" />,
      title: "Global Link",
      description:
        "Seamlessly cross-ref total synthesis. Study in 50+ languages with one single feature.",
      color: "from-cyan-500 to-blue-500",
    },
  ];

  const faqs = [
    {
      question: "How does Neural Synthesis work?",
      answer:
        "StudySynth utilizes a fractal-based neural network that processes semantic relationships in real time. It maps data into a multidimensional knowledge graph before distilling them into the most potent concepts.",
    },
    {
      question: "Are the quizzes truly adaptive?",
      answer:
        "Yes, our quantum quiz system adapts in real-time based on your performance and learning patterns.",
    },
    {
      question: "What about data security?",
      answer:
        "We use enterprise-grade encryption and never share your personal study data with third parties.",
    },
    {
      question: "Can I sync across devices?",
      answer:
        "Absolutely! Your progress syncs seamlessly across all your devices in real-time.",
    },
  ];

  return (
    <div className="min-h-screen bg-black text-white">
      {/* Navigation */}
      <nav className="fixed top-0 w-full z-50 bg-black/80 backdrop-blur-sm border-b border-gray-800">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center">
              <Brain className="w-5 h-5" />
            </div>
            <span className="text-xl font-bold">StudySynth</span>
          </div>
          <div className="hidden md:flex items-center gap-8">
            <a href="#" className="text-gray-300 hover:text-white transition">
              HOW
            </a>
            <a href="#" className="text-gray-300 hover:text-white transition">
              FEATURES
            </a>
            <a href="#" className="text-gray-300 hover:text-white transition">
              FAQ
            </a>
            <a href="#" className="text-gray-300 hover:text-white transition">
              ABOUT
            </a>
          </div>
          <div className="flex items-center gap-4">
            <button className="text-sm hover:text-gray-300 transition">
              Sign In
            </button>
            <Link
              href="/login"
              className="px-6 py-2 bg-white text-black rounded-lg font-semibold hover:bg-gray-200 transition text-center"
            >
              GET STARTED
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="pt-32 pb-20 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-block px-4 py-1 bg-blue-500/10 border border-blue-500/30 rounded-full text-blue-400 text-sm mb-8">
            ★ SCHOOL TUTORING LEADER
          </div>
          <h1 className="text-6xl md:text-7xl font-bold mb-6">
            Synthesize Your
            <br />
            <span className="bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">
              Future
            </span>
          </h1>
          <p className="text-gray-400 text-lg mb-8 max-w-2xl mx-auto">
            Experience the next generation of learning. Transform raw data into
            structured wisdom and mastery with AI that understands you.
          </p>
          <div className="flex items-center justify-center gap-4 mb-8">
            <Link
              href="/login"
              className="px-8 py-3 border border-gray-700 rounded-lg hover:bg-gray-900 transition font-semibold inline-block text-center"
            >
              GET STARTED
            </Link>
          </div>
          <div className="flex items-center justify-center gap-2">
            <div className="flex -space-x-2">
              {["🧑", "👩", "👨", "👦"].map((emoji, i) => (
                <div
                  key={i}
                  className="w-8 h-8 rounded-full bg-gray-800 flex items-center justify-center border-2 border-black"
                >
                  {emoji}
                </div>
              ))}
            </div>
            <span className="text-xs text-gray-500">
              TRUSTED BY 84,000+ STUDENTS GLOBALLY
            </span>
          </div>
        </div>
      </section>

      {/* Stats Section */}
      <section className="py-16 px-6 border-y border-gray-800">
        <div className="max-w-6xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-8">
          {stats.map((stat, index) => (
            <div key={index} className="text-center">
              <div className="text-4xl md:text-5xl font-bold mb-2">
                {stat.value}
              </div>
              <div className="text-xs text-gray-500 tracking-wider">
                {stat.label}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Tools Section */}
      <section className="py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <div className="mb-12">
            <h2 className="text-4xl md:text-5xl font-bold mb-4">
              Tools for the
              <br />
              <span className="bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">
                Augmented Mind
              </span>
            </h2>
            <p className="text-gray-400">
              We&apos;ve re-designed the study cycle from the ground up for the
              AI era.
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {tools.map((tool, index) => (
              <div
                key={index}
                className="bg-gradient-to-br from-gray-900 to-black border border-gray-800 rounded-2xl p-6 hover:border-gray-700 transition group"
              >
                <div
                  className={`w-12 h-12 bg-gradient-to-br ${tool.color} rounded-xl flex items-center justify-center mb-4 group-hover:scale-110 transition`}
                >
                  {tool.icon}
                </div>
                <h3 className="text-xl font-semibold mb-3">{tool.title}</h3>
                <p className="text-gray-400 text-sm leading-relaxed">
                  {tool.description}
                </p>
              </div>
            ))}
          </div>
          <div className="text-right mt-8">
            <button className="text-sm text-gray-400 hover:text-white transition border border-gray-800 px-6 py-2 rounded-lg">
              SEE TOOLS GUIDE →
            </button>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 px-6 bg-gradient-to-b from-black via-blue-950/20 to-black">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="text-4xl md:text-5xl font-bold mb-6">
            Evolve Your
            <br />
            <span className="bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">
              Study Flow
            </span>
          </h2>
          <p className="text-gray-400 mb-8 max-w-2xl mx-auto">
            The bridge between information and mastery lies dispersed. Access
            the full spectrum of your intelligence.
          </p>
          <Link
            href="/login"
            className="px-10 py-4 border-2 border-blue-500 text-blue-400 rounded-lg hover:bg-blue-500/10 transition font-semibold inline-block text-center"
          >
            GET STARTED
          </Link>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="py-20 px-6">
        <div className="max-w-3xl mx-auto">
          <h2 className="text-4xl md:text-5xl font-bold text-center mb-4">
            Intelligence{" "}
            <span className="bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">
              Report
            </span>
          </h2>
          <p className="text-center text-gray-500 mb-12 text-sm">
            STUDENT RESEARCH
          </p>
          <div className="space-y-4">
            {faqs.map((faq, index) => (
              <div
                key={index}
                className="border border-red-200 rounded-2xl overflow-hidden hover:border-blue-300 transition"
              >
                <button
                  onClick={() =>
                    setExpandedFaq(expandedFaq === index ? null : index)
                  }
                  className="w-full px-6 py-5 flex items-center justify-between text-left"
                >
                  <span className="font-medium">{faq.question}</span>
                  <div className="w-8 h-8 rounded-full bg-gray-800 flex items-center justify-center flex-shrink-0 ml-4">
                    {expandedFaq === index ? (
                      <ChevronUp className="w-4 h-4 text-blue-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-gray-400" />
                    )}
                  </div>
                </button>
                {expandedFaq === index && (
                  <div className="px-6 pb-5">
                    <p className="text-gray-400 leading-relaxed">
                      {faq.answer}
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-gray-800 py-12 px-6">
        <div className="max-w-6xl mx-auto">
          <div className="grid md:grid-cols-4 gap-8 mb-12">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center">
                  <Brain className="w-5 h-5" />
                </div>
                <span className="text-xl font-bold">StudySynth</span>
              </div>
              <p className="text-gray-500 text-sm">
                Level up your mind with revolutionary AI-powered learning
                crafted through thousands of synthetic sessions.
              </p>
              <div className="flex gap-3 mt-6">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="w-10 h-10 bg-gray-900 rounded-lg hover:bg-gray-800 transition cursor-pointer"
                  ></div>
                ))}
              </div>
            </div>
            <div>
              <h4 className="font-semibold mb-4 text-sm">NAVIGATION</h4>
              <div className="space-y-3 text-sm text-gray-400">
                <div className="hover:text-white cursor-pointer">
                  For Teachers
                </div>
                <div className="hover:text-white cursor-pointer">
                  Application Store
                </div>
              </div>
            </div>
            <div>
              <h4 className="font-semibold mb-4 text-sm">ECOSYSTEM</h4>
              <div className="space-y-3 text-sm text-gray-400">
                <div className="hover:text-white cursor-pointer">
                  Live Sessions
                </div>
                <div className="hover:text-white cursor-pointer">Tokens</div>
              </div>
            </div>
            <div>
              <h4 className="font-semibold mb-4 text-sm">MORE SUPPORT</h4>
              <div className="space-y-3 text-sm text-gray-400">
                <div className="hover:text-white cursor-pointer">
                  Help Center
                </div>
                <div className="hover:text-white cursor-pointer">
                  Community Note
                </div>
                <div className="hover:text-white cursor-pointer">
                  Privacy Policy
                </div>
                <div className="hover:text-white cursor-pointer">
                  Security Updates
                </div>
              </div>
            </div>
          </div>
          <div className="pt-8 border-t border-gray-800 flex flex-col md:flex-row justify-between items-center gap-4 text-sm text-gray-500">
            <div>© 2025 STUDYSYNTH INCAI. ALL RIGHTS RESERVED</div>
            <div className="flex gap-6">
              <button className="hover:text-white transition">PRIVACY</button>
              <button className="hover:text-white transition">SECURITY</button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
