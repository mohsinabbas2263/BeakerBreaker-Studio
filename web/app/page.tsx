import type { Metadata } from "next";
import Welcome from "@/components/welcome/Welcome";

const title = "Beaker Breakers Studio: a chemistry lab on any screen";
const description = "Students of Classes 9 to 12 do the practicals of the Punjab and Federal boards on a 3D bench, on a laptop or a phone.";

export const metadata: Metadata = {
  title,
  description,
  metadataBase: new URL("https://beakerbreakerstudio.me"),
  openGraph: { title, description, type: "website", url: "/", images: [{ url: "/welcome/share.jpg", width: 1200, height: 630, alt: "A flame test on the 3D lab bench" }] },
};

export default function Root() {
  return <Welcome />;
}
