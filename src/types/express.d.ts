declare global {
  namespace Express {
    interface Request {
      user?: {
        id: number;
        name: string;
        email: string;
        tenantId?: string | null;
        membershipCreatedAt?: Date | null;
        sessionId: number;
        role?: string;
      };
    }
  }
}

export {};