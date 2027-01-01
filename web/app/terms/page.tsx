import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { TEAM_EMAIL } from "@/lib/contact";

export const metadata: Metadata = { title: "Terms and Privacy Policy | Beaker Breakers Studio" };

/**
 * Open to everyone, signed in or not. After an important change, give User::TERMS_VERSION
 * in the backend the new date: every user is then asked to agree again.
 * What is said here about data must stay true of the code.
 */
const H = ({ id, children }: { id?: string; children: React.ReactNode }) => (
  <h2 id={id} className="mt-9 mb-2 font-fredoka font-600 text-[21px] text-ink scroll-mt-4">{children}</h2>
);
const List = ({ children }: { children: React.ReactNode }) => <ul className="list-disc pl-6 space-y-1.5">{children}</ul>;

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-sky">
      <main className="mx-auto max-w-3xl bg-white min-h-screen px-5 py-8 md:px-12 md:py-12 text-[16px] leading-relaxed font-600 text-[#465468]">
        <Link href="/login" className="inline-flex items-center gap-2.5 min-h-[44px] font-fredoka font-600 text-ink">
          <Image src="/brand/mark.png" alt="" width={256} height={317} className="h-9 w-auto" /> Beaker Breakers Studio
        </Link>
        <h1 className="mt-6 font-fredoka font-600 text-[30px] md:text-[36px] leading-tight text-ink">Terms and Privacy Policy</h1>
        <p className="mt-1 text-[15px]">Last updated: January 1, 2027</p>
        <p className="mt-5">Welcome to Beaker Breakers Studio, a gamified virtual chemistry lab. Your school makes your account. By ticking the box at your first sign-in, you agree to these terms. Please read them carefully.</p>

        <H>1. Who can use the app</H>
        <List>
          <li>Beaker Breakers Studio is an educational app for students and teachers.</li>
          <li>You need an account from your school administrator, with an email address.</li>
          <li>You are responsible for keeping your password private and for everything done under your account.</li>
        </List>

        <H>2. What the app is for</H>
        <List>
          <li>The app lets you perform chemistry experiments in a safe virtual lab.</li>
          <li>Virtual results are for learning only. Do not try experiments from the app in a real lab without a teacher and proper safety equipment.</li>
        </List>

        <H>3. Acceptable use</H>
        <p className="mb-1.5">You agree not to:</p>
        <List>
          <li>Share your account with others or use someone else&apos;s account.</li>
          <li>Try to hack, break or overload the app or its servers.</li>
          <li>Upload or type anything offensive, harmful or illegal.</li>
          <li>Copy or resell the app&apos;s content without permission.</li>
        </List>
        <p className="mt-2">We may suspend accounts that break these rules.</p>

        <H id="privacy">4. Camera use</H>
        <List>
          <li>Some lab activities may ask for access to your camera.</li>
          <li>The camera is used only with your permission, and only while a lab activity is running.</li>
          <li><strong className="font-800 text-ink">Nothing from the camera is sent to our servers or to anyone else, and we save no photos or videos.</strong> If you press the photo button in AR mode, the picture is saved on your own device only.</li>
          <li>You can deny or turn off camera access at any time in your browser or device settings. Some camera-based activities may not work without it.</li>
        </List>

        <H>5. What data we collect</H>
        <p className="mb-1.5">We collect only what the app needs to work:</p>
        <List>
          <li><strong className="font-800 text-ink">Account details:</strong> your name, email address, school, class and the avatar you choose.</li>
          <li><strong className="font-800 text-ink">Password:</strong> stored as a secure hash, never as plain text. Nobody, not even an admin, can see your real password.</li>
          <li><strong className="font-800 text-ink">Learning progress:</strong> the labs you do and your steps in them, your quiz and safety test answers, scores, points and achievements.</li>
          <li><strong className="font-800 text-ink">Security records:</strong> when you sign in, and for important account changes the internet address they came from.</li>
          <li><strong className="font-800 text-ink">Notifications:</strong> if you allow them, a code that lets us send them to your browser or phone.</li>
        </List>
        <p className="mt-2">We do <strong className="font-800 text-ink">not</strong> collect camera images, location, contacts or payment details.</p>

        <H>6. How we use your data</H>
        <List>
          <li>To create and manage your account.</li>
          <li>To save your progress, scores and achievements.</li>
          <li>To show your name, avatar, rank and points on the leaderboard, and your progress to your teachers and your school administrator.</li>
          <li>To improve the app.</li>
        </List>
        <p className="mt-2">We do not sell your data or use it for advertising.</p>

        <H>7. AI features</H>
        <List>
          <li>Where AI help is switched on, the questions you type to the AI assistant may be sent to an AI service provider to generate an answer.</li>
          <li>A readiness report may be written with AI. Only the scores are sent for it, without your name.</li>
          <li>Do not type personal or sensitive information into the AI assistant.</li>
          <li>AI answers can sometimes be wrong. Check important facts with your teacher or textbook.</li>
        </List>

        <H>8. How we protect your data</H>
        <List>
          <li>Passwords are hashed.</li>
          <li>Access to the database is restricted and protected.</li>
          <li>Data is sent over secure connections where the hosting allows it.</li>
        </List>
        <p className="mt-2">No system is 100% secure, but we take reasonable steps to keep your data safe.</p>

        <H>9. Your choices</H>
        <List>
          <li>Students can change their name and avatar on their profile. To change an email address, ask your school administrator.</li>
          <li>You can ask us to delete your account and data at any time by contacting us. Safety certificates and security records may have to be kept.</li>
        </List>

        <H>10. Changes to these terms</H>
        <p>We may update these terms from time to time. If we make important changes, we will let you know in the app.</p>

        <H>11. Contact us</H>
        <p>For any questions about these terms or your data, contact the Beaker Breakers Studio team at: <a href={`mailto:${TEAM_EMAIL}`} className="font-800 text-[#0b6aa3] underline underline-offset-4 break-all">{TEAM_EMAIL}</a></p>
      </main>
    </div>
  );
}
