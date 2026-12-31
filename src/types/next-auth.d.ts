import { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    notionConnected?: boolean;
    user: {
      id: string;
    } & DefaultSession["user"];
  }
}
