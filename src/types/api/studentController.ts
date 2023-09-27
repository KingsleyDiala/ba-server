export interface registerStudentRequestType {
  email: string;
  password: string;
  first_name: string;
  last_name: string;
  middle_name?: string;
  telephone: string;
  address: string;
  city: string;
  postcode: string;
  birthday: string;
  gender: string;
}
