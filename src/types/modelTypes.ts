import { Invoice, Ticket, Student, Order, } from "@prisma/client"

interface studentType {
  id: number
  first_name: string
  last_name: string 
  middle_name: string
  gender: string 
  birthday: string 
  email: string 
  telephone: string
  address: string 
  city: string 
  postcode: string
  tickets: Ticket[]
  orders: Order[]
  invoices: Invoice[]
  created_by: number
  created_at: Date 
  updated_by: number 
  updated_at?: Date
};


interface ticketType {
  id: number
  student: Student
  student_id: number
  units: number  
  price: number
  drive_type: string
  comment: string
  payment_method: string   
  paid: boolean
  oder?: Order
  created_by: number
  created_at: Date
  updated_by?: number
  updated_at?: Date
}

interface orderType {
  id: number
  student: Student
  student_id: number
  ticket: Ticket
  ticket_id: number
  invoice: Invoice
}