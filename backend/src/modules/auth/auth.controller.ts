import type { Request, Response } from 'express';
import { asyncHandler } from '../../middleware/asyncHandler';
import type { AuthService } from './auth.service';
import type { LoginInput, RegisterInput } from './auth.schemas';

export class AuthController {
  constructor(private readonly auth: AuthService) {}

  register = asyncHandler(async (req: Request, res: Response) => {
    const result = await this.auth.register(req.body as RegisterInput);
    res.status(201).json(result);
  });

  login = asyncHandler(async (req: Request, res: Response) => {
    const result = await this.auth.login(req.body as LoginInput);
    res.status(200).json(result);
  });

  me = asyncHandler(async (req: Request, res: Response) => {
    const user = await this.auth.me(req.user!.id);
    res.status(200).json({ user });
  });
}
