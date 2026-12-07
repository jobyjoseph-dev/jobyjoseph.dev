import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";
import { site } from "./site.config";

const projects = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/projects" }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    url: z.string().url().optional(),
    repo: z.string().url().optional(),
    tags: z.array(z.string()).default([]),
    date: z.coerce.date(),
    featured: z.boolean().default(false),
  }),
});

const blog = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/blog" }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
  }),
});

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

// Fetches the latest videos (YouTube RSS returns the most recent ~15) at build time.
const videos = defineCollection({
  loader: async () => {
    const channelId = site.youtubeChannelId;
    if (!channelId) {
      console.warn("[videos] site.youtubeChannelId is empty; skipping fetch.");
      return [];
    }
    try {
      const res = await fetch(
        `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`,
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const xml = await res.text();
      return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => {
        const pick = (re: RegExp) => decode(e.match(re)?.[1] ?? "");
        const id = pick(/<yt:videoId>(.*?)<\/yt:videoId>/);
        return {
          id,
          title: pick(/<title>(.*?)<\/title>/),
          description: pick(/<media:description>([\s\S]*?)<\/media:description>/)
            .split("\n")[0]
            .slice(0, 200),
          youtubeId: id,
          date: pick(/<published>(.*?)<\/published>/),
        };
      });
    } catch (err) {
      console.warn(`[videos] fetch failed, building without videos: ${err}`);
      return [];
    }
  },
  schema: z.object({
    title: z.string(),
    description: z.string(),
    youtubeId: z.string(),
    date: z.coerce.date(),
  }),
});

export const collections = { projects, blog, videos };
