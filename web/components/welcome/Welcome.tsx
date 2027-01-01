"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { TEAM_EMAIL as EMAIL } from "@/lib/contact";

/**
 * The first page for someone with no account: a principal, a teacher, a parent. Every
 * picture on it is the lab itself. A signed-in user goes straight on to their own page.
 */
const SALTS = [
  { key: "sodium", name: "Sodium", colour: "golden yellow", dot: "#E59A5C" },
  { key: "potassium", name: "Potassium", colour: "lilac", dot: "#9B8CFF" },
  { key: "calcium", name: "Calcium", colour: "brick red", dot: "#B2486A" },
  { key: "barium", name: "Barium", colour: "apple green", dot: "#6FDB92" },
  { key: "copper", name: "Copper", colour: "blue-green", dot: "#2FAFD8" },
] as const;

const PHONE = { href: "tel:+923069879036", label: "+92 306 9879036" };
const WHATSAPP = "https://wa.me/923069879036";
const TEAM = [
  { name: "Syed Mohsin Abbas", work: "Server, security, all the diagrams and part of the documentation", email: "mohsinabbas2263@gmail.com" },
  { name: "Rabail Mehboob", work: "Idea, screen design and documentation", email: "rabailbutt13@gmail.com" },
];

const ring = "focus:outline-none focus-visible:ring-4 focus-visible:ring-[#0277bd]/40";
const primary = `inline-flex items-center justify-center min-h-[48px] px-6 rounded-2xl font-fredoka font-600 text-[17px] text-white bg-[#0277bd] hover:bg-[#01669f] transition-colors ${ring}`;
const secondary = `inline-flex items-center justify-center min-h-[48px] px-6 rounded-2xl font-fredoka font-600 text-[17px] text-[#0b5c86] bg-white hover:bg-sky transition-colors ${ring}`;
const link = `font-800 text-[#0b6aa3] underline underline-offset-4 decoration-2 decoration-blue/50 hover:decoration-[#0277bd] rounded ${ring}`;
const wide = "mx-auto w-full max-w-6xl px-5 md:px-8";
const h2 = "font-fredoka font-600 text-[28px] md:text-[36px] leading-[1.15] text-ink [text-wrap:balance]";
const body = "text-[17px] leading-relaxed font-600 text-[#465468]";

export default function Welcome() {
  const router = useRouter();
  const [salt, setSalt] = useState<(typeof SALTS)[number]>(SALTS[1]);

  useEffect(() => {
    try {
      const user = localStorage.getItem("bb_token") && JSON.parse(localStorage.getItem("bb_user") ?? "null");
      if (user) router.replace(user.role === "administrator" ? "/admin-redirect" : user.role === "teacher" ? "/teacher/dashboard" : "/home");
    } catch {}
  }, [router]);

  return (
    <div className="min-h-screen bg-white">
      <header className="absolute inset-x-0 top-0 z-20">
        <div className={`${wide} flex items-center gap-3 pt-4`}>
          <Image src="/brand/mark.png" alt="" width={256} height={317} priority className="h-11 w-auto" />
          <span className="font-fredoka font-600 text-[17px] sm:text-[19px] leading-tight text-ink">Beaker Breakers Studio</span>
          <nav aria-label="Main" className="ml-auto flex items-center gap-1 sm:gap-3">
            <a href="#about" className={`hidden sm:inline-flex min-h-[44px] items-center px-3 rounded-xl font-800 text-[15px] text-[#0b5c86] hover:bg-white/60 ${ring}`}>About us</a>
            <a href="#contact" className={`hidden sm:inline-flex min-h-[44px] items-center px-3 rounded-xl font-800 text-[15px] text-[#0b5c86] hover:bg-white/60 ${ring}`}>Contact</a>
            <Link href="/login" className={`${primary} !min-h-[44px] !px-5 !text-[16px] whitespace-nowrap`}>Sign in</Link>
          </nav>
        </div>
      </header>

      <main>
        {/* The bench itself: the visitor does a flame test before reading anything about the product. */}
        <section aria-label="Welcome" className="relative overflow-hidden bg-[#c5dcef] md:min-h-[640px] min-[1200px]:min-h-[540px] md:h-[88vh] md:max-h-[820px] flex flex-col">
          <div className="order-2 md:order-none relative h-[400px] md:h-auto md:absolute md:inset-0" aria-hidden>
            {SALTS.map(s => (
              <Image key={s.key} src={`/welcome/flame-${s.key}.webp`} alt="" width={2400} height={1100} priority={s.key === "potassium"}
                     className={`absolute inset-0 w-full h-full object-cover object-[84%_50%] md:object-[57%_40%] lg:object-[48%_40%] transition-opacity duration-500 motion-reduce:transition-none ${s.key === salt.key ? "opacity-100" : "opacity-0"}`} />
            ))}
          </div>
          <div className={`${wide} relative z-10 pt-24 pb-6 md:pb-0 md:my-auto md:pt-16`}>
            <div className="md:max-w-[500px]">
              <h1 className="font-fredoka font-600 text-[40px] md:text-[58px] leading-[1.05] text-ink [text-wrap:balance]">A chemistry lab on any screen</h1>
              <p className="mt-4 text-[18px] md:text-[20px] leading-relaxed font-700 text-[#34435a]">
                Students of Classes 9 to 12 do the practicals of the Punjab and Federal boards themselves, on a 3D bench. No chemicals, no broken glass, and as many tries as they need.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <a href="#contact" className={primary}>Contact us</a>
                <Link href="/login" className={secondary}>Sign in to your lab</Link>
              </div>
            </div>
          </div>
          <div className="order-3 md:order-none relative z-10 md:absolute md:bottom-6 md:right-8 bg-white md:rounded-[22px] md:shadow-card px-5 py-4 md:w-[430px] min-[1200px]:w-[590px]">
            <p id="salt" className="font-fredoka font-600 text-[16px] text-ink">Try it: put a salt in the flame</p>
            <div role="radiogroup" aria-labelledby="salt" className="mt-2.5 flex flex-wrap gap-2">
              {SALTS.map(s => (
                <button key={s.key} type="button" role="radio" aria-checked={s.key === salt.key} onClick={() => setSalt(s)}
                        className={`min-h-[44px] px-3 rounded-xl flex items-center gap-2 text-[15px] font-800 transition-colors ${ring} ${s.key === salt.key ? "bg-[#0277bd] text-white" : "bg-sky text-[#17638a] hover:bg-[#d7edfb]"}`}>
                  <span aria-hidden className="w-3 h-3 rounded-full ring-2 ring-white" style={{ background: s.dot }} />{s.name}
                </button>
              ))}
            </div>
            <p role="status" className="mt-2.5 text-[15px] font-700 text-[#465468]">{salt.name} colours the flame {salt.colour}.</p>
          </div>
        </section>

        <section className={`${wide} py-16 md:py-24 grid gap-10 md:grid-cols-[1.05fr_1fr] md:gap-16 items-center`}>
          <Image src="/welcome/metals.webp" alt="Magnesium, zinc, iron and copper in dilute acid. Magnesium bubbles most, copper not at all." width={1030} height={820} className="w-full h-auto rounded-[28px]" />
          <div>
            <h2 className={h2}>Students do the experiment themselves</h2>
            <p className={`${body} mt-4`}>They put on goggles, set up the apparatus, pour, heat and read the scale. A wrong move gets a reason straight away, and they put it right.</p>
            <dl className="mt-6 divide-y-2 divide-sky">
              {[
                ["40+ experiments", "Classes 9 to 12, from the textbooks and board practical lists."],
                ["Safety comes first", "No experiment opens until the first safety test is passed. Passing all four earns a certificate."],
                ["A quiz after each one", "80% passes, and a student can try again."],
              ].map(([t, d]) => (
                <div key={t} className="py-3.5">
                  <dt className="font-fredoka font-600 text-[18px] text-ink">{t}</dt>
                  <dd className="text-[16px] font-600 text-[#465468]">{d}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="bg-[#dff3ea]">
          <div className={`${wide} py-16 md:py-24`}>
            <div className="max-w-[620px]">
              <h2 className={h2}>The bench can stand on their own table</h2>
              <p className={`${body} mt-4`}>In AR mode the phone&apos;s camera shows the bench in the room. Every experiment has it. Where a phone has no live AR, the same bench opens in the camera picture or in the lab room, and nothing is recorded.</p>
            </div>
            <div className="mt-10 flex flex-col md:flex-row items-center md:items-end gap-8">
              <Image src="/welcome/ar-sideways.webp" alt="Phone held sideways: the bench on the left, the controls on the right" width={1266} height={585} className="w-full md:flex-1 md:min-w-0 h-auto rounded-[22px] border-[7px] border-ink" />
              <Image src="/welcome/ar-upright.webp" alt="Phone held upright: the bench above, the controls below" width={585} height={1266} className="w-[220px] h-auto rounded-[26px] border-[7px] border-ink" />
            </div>
          </div>
        </section>

        <section className={`${wide} py-16 md:py-24 grid gap-12 md:grid-cols-2 md:gap-16`}>
          <div>
            <h2 className={h2}>How a school starts</h2>
            <ol className="mt-6 space-y-5">
              {[
                ["Talk to us", "Tell us your classes, your board and how many students you have."],
                ["We open your school", "Your school gets its own administrator, who adds teachers and students, one by one or from a file."],
                ["Students sign in", "On a laptop or a phone, in the browser. Nothing to install."],
              ].map(([t, d], i) => (
                <li key={t} className="flex gap-4">
                  <span aria-hidden className="flex-shrink-0 w-10 h-10 rounded-full bg-sky text-[#0b5c86] font-fredoka font-600 text-[18px] flex items-center justify-center">{i + 1}</span>
                  <div><h3 className="font-fredoka font-600 text-[18px] text-ink">{t}</h3><p className="text-[16px] font-600 text-[#465468]">{d}</p></div>
                </li>
              ))}
            </ol>
          </div>
          <div>
            <h2 className={h2}>What teachers see</h2>
            <p className={`${body} mt-4`}>Teachers see their own classes only: who has finished which experiment, who needs help with safety, and a readiness report for each student. They can set tasks and send a message to the class.</p>
            <p className={`${body} mt-4`}>The leaderboard shows points for careful work. It never rewards speed, and points are never taken away.</p>
          </div>
        </section>

        <section id="about" className="bg-sky scroll-mt-4">
          <div className={`${wide} py-16 md:py-24 grid gap-10 md:grid-cols-[1fr_1.1fr] md:gap-16`}>
            <div>
              <h2 className={h2}>About us</h2>
              <p className={`${body} mt-4`}>Beaker Breakers Studio is the final year project of two BS Computer Science students at the University of Chenab, Gujrat. We built it for schools where a practical is read from the book because the lab is small, costly or not there.</p>
              <p className={`${body} mt-4`}>It is offered to schools by Morabi Merge Solutions.</p>
            </div>
            <ul className="space-y-6 self-center">
              {TEAM.map(p => (
                <li key={p.name}>
                  <h3 className="font-fredoka font-600 text-[21px] text-ink">{p.name}</h3>
                  <p className="text-[16px] font-600 text-[#465468]">{p.work}</p>
                  <a href={`mailto:${p.email}`} className={`${link} inline-block py-2 text-[16px] break-all`}>{p.email}</a>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="contact" className="bg-[#0b5c86] text-white scroll-mt-4">
          <div className={`${wide} py-14 md:py-20 md:flex md:items-end md:justify-between gap-10`}>
            <div className="max-w-[520px]">
              <h2 className="font-fredoka font-600 text-[28px] md:text-[36px] leading-[1.15]">See it in your school</h2>
              <p className="mt-3 text-[17px] leading-relaxed font-600 text-[#dcefFA]">Message us for a demo or a plan for your number of students.</p>
              <p className="mt-5 text-[17px] font-700 leading-loose">
                <a href={`mailto:${EMAIL}`} className="underline underline-offset-4 break-all rounded focus:outline-none focus-visible:ring-4 focus-visible:ring-white/60">{EMAIL}</a><br />
                <a href={PHONE.href} className="underline underline-offset-4 rounded focus:outline-none focus-visible:ring-4 focus-visible:ring-white/60">{PHONE.label}</a>
              </p>
            </div>
            <div className="mt-7 flex flex-wrap gap-3">
              <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" className={secondary}>Message on WhatsApp</a>
              <a href={`mailto:${EMAIL}?subject=${encodeURIComponent("Beaker Breakers for our school")}`} className={`${secondary} !bg-transparent !text-white ring-2 ring-inset ring-white/70 hover:!bg-white/10`}>Send an email</a>
            </div>
          </div>
        </section>
      </main>

      <footer className={`${wide} py-7 flex flex-wrap items-center gap-x-6 gap-y-2 text-[15px] font-700 text-[#56657a]`}>
        <span>© 2026 Beaker Breakers Studio</span>
        <Link href="/terms" className={`${link} py-2 sm:ml-auto`}>Terms and Privacy</Link>
        <Link href="/login" className={`${link} py-2`}>Sign in</Link>
      </footer>
    </div>
  );
}
