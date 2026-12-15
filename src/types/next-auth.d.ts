import type { Role } from "@prisma/client";
import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      avatar: string | null;
      roles: Role[];
      sessionVersion: number;
    } & DefaultSession["user"];
  }

  interface User {
    sessionVersion?: number;
    avatar?: string | null;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    sessionVersion?: number;
    id: string;
    avatar: string | null;
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    sessionVersion?: number;
    id: string;
    avatar: string | null;
  }
}
