export const site = {
  name: "Joby Joseph",
  tagline: "Engineer, builder, writer.",
  bio: "I build things on the web and share what I learn through writing and video.",
  url: "https://jobyjoseph.dev",
  email: "unique.joby@gmail.com",
  socials: {
    github: "https://github.com/jobyjoseph",
    youtube: "https://www.youtube.com/@jobyjoseph",
    x: "https://x.com/jobyjoseph",
    linkedin: "https://www.linkedin.com/in/jobyjoseph",
  },
} as const;

export const nav = [
  { href: "/", label: "Home" },
  { href: "/projects", label: "Projects" },
  { href: "/blog", label: "Blog" },
  { href: "/videos", label: "Videos" },
] as const;
