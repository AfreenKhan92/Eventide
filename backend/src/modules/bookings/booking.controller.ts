import type { Request, Response } from 'express';
import { asyncHandler } from '../../middleware/asyncHandler';
import type { BookingService } from './booking.service';

export class BookingController {
  constructor(private readonly bookings: BookingService) {}

  mine = asyncHandler(async (req: Request, res: Response) => {
    const bookings = await this.bookings.myBookings(req.user!.id);
    res.status(200).json(bookings);
  });

  cancel = asyncHandler(async (req: Request, res: Response) => {
    const booking = await this.bookings.cancel(req.params.id as string, req.user!.id);
    res.status(200).json(booking);
  });
}
