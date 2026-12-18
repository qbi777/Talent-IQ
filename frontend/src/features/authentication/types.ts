export interface AdminUser {
  uid: string;
  facultyId: string;
  email: string;
  name: string;
  department: string;
  role: 'super_admin' | 'faculty';
}

export interface AuthStatusResponse {
  authenticated: boolean;
  user: AdminUser | null;
}
