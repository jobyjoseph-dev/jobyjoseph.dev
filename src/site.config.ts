export const site = {
  name: "Joby Joseph",
  tagline: "Engineer, builder, writer.",
  bio: "I build things on the web and share what I learn through writing and video.",
  url: "https://jobyjoseph.dev",
  // Channel ID (starts with "UC") from youtube.com/account_advanced. Needed for auto-fetching videos.
  youtubeChannelId: "",
  socials: {
    github: "https://github.com/jobyjoseph-dev",
    youtube: "https://www.youtube.com/@YOUR_HANDLE", // TODO: replace with real channel
    linkedin: "https://www.linkedin.com/in/jobyjoseph20",
  },
} as const;

export const nav = [
  { href: "/", label: "Home" },
  { href: "/projects", label: "Projects" },
  { href: "/blog", label: "Blog" },
  { href: "/videos", label: "Videos" },
] as const;
