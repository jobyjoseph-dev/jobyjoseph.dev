export const site = {
  name: "Joby Joseph",
  tagline: "Senior Platform Engineer.",
  bio: "I turn infrastructure into safe, repeatable building blocks on Google Cloud and Azure, and write about platform engineering, infrastructure as code and AI platforms.",
  url: "https://jobyjoseph.dev",
  availability: "Open to Senior Platform Engineer roles · GCP, Azure and AI platforms",
  // Path to the public résumé PDF (e.g. "/joby-joseph-resume.pdf"). Buttons are hidden while empty.
  resume: "/joby-joseph-resume.pdf",
  // Channel ID (starts with "UC") from youtube.com/account_advanced. Needed for auto-fetching videos.
  youtubeChannelId: "",
  socials: {
    github: "https://github.com/jobyjoseph-dev",
    youtube: "", // TODO: add channel URL; link is hidden while empty
    linkedin: "https://www.linkedin.com/in/jobyjoseph20",
  },
} as const;

export const nav = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/projects", label: "Projects" },
  { href: "/blog", label: "Blog" },
  // { href: "/videos", label: "Videos" }, // re-enable once the YouTube channel is ready
] as const;
