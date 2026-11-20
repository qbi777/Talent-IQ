
import { useState } from 'react';
import { facultySignIn, registerFacultyWithPassword } from '../services/firebaseAuth';
import { authApi } from '../services/api';

interface FacultyLoginViewProps {
  onBackHome: () => void;
}

export const FacultyLoginView = ({ onBackHome }: FacultyLoginViewProps) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async () => {
    setError('');
    setMessage('');

    if (!email.trim() || !password) {
      setError('Please enter your Gmail and password.');
      return;
    }

    if (password.length < 6) {
      setError('Password must contain at least 6 characters.');
      return;
    }

    setIsLoading(true);

    try {
      if (isRegistering) {
        await authApi.checkFacultyRegistration(email);

        await registerFacultyWithPassword(email, password);

        setMessage(
          'Account created! Please check your Gmail and verify your email before signing in.'
        );
        setIsRegistering(false);
        setPassword('');
      } else {
        await facultySignIn(email, password);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Something went wrong.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-6 py-12 text-[#1d1d1f]">
      <div className="apple-card-static w-full max-w-md p-8 space-y-6">
        <button
          type="button"
          onClick={onBackHome}
          className="text-sm text-[#0071e3] hover:underline"
        >
          ← Back to Home
        </button>

        <div className="space-y-2">
          <p className="text-sm font-semibold text-[#0071e3]">
            Talent-IQ Faculty Portal
          </p>

          <h1 className="text-3xl font-bold">
            {isRegistering ? 'Create Faculty Account' : 'Faculty Sign In'}
          </h1>

          <p className="text-sm text-[#6E6E73]">
            {isRegistering
              ? 'Use the Gmail address registered by your Super Admin.'
              : 'Sign in using your registered Gmail and password.'}
          </p>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-2">
              Gmail Address
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@gmail.com"
              className="w-full rounded-xl border border-black/10 px-4 py-3 outline-none focus:border-[#0071e3]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="w-full rounded-xl border border-black/10 px-4 py-3 outline-none focus:border-[#0071e3]"
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}

        {message && (
          <p role="status" className="text-sm text-green-700">
            {message}
          </p>
        )}

        <button
          type="button"
          onClick={handleSubmit}
          disabled={isLoading}
          className="w-full rounded-xl bg-[#0071e3] px-5 py-3 font-semibold text-white disabled:opacity-50"
        >
          {isLoading
            ? 'Please wait...'
            : isRegistering
              ? 'Create Account'
              : 'Sign In'}
        </button>

        <div className="text-center text-sm text-[#6E6E73]">
          {isRegistering
            ? 'Already have an account?'
            : "Don't have an account yet?"}{' '}
          <button
            type="button"
            onClick={() => {
              setIsRegistering(!isRegistering);
              setError('');
              setMessage('');
            }}
            className="font-semibold text-[#0071e3] hover:underline"
          >
            {isRegistering ? 'Sign In' : 'Create Account'}
          </button>
        </div>
      </div>
    </div>
  );
};
