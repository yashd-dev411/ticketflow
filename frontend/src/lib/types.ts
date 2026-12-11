export type Role = "user" | "admin";

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export interface EventItem {
  id: number;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: number;
  seatsAvailable: number;
  totalSeats: number;
}

export interface BookingEventSummary {
  id: number;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
}

export interface Booking {
  id: number;
  userId: number;
  eventId: number;
  numberOfTickets: number;
  totalPrice: number;
  dateTime: string;
  status: "confirmed" | "cancelled";
  event: BookingEventSummary;
}

export interface EventInput {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: number;
  seatsAvailable: number;
}
