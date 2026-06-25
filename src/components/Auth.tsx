import React, { useState } from 'react';
import { supabase } from '../lib/supabase';
import { Package } from 'lucide-react';
import { FcGoogle } from 'react-icons/fc';
import toast from 'react-hot-toast';

export const Auth: React.FC = () => {
  const [isSignUp, setIsSignUp] = useState(false);
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [orgName, setOrgName] = useState('');
  const [loading, setLoading] = useState(false);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (isForgotPassword) {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/auth?reset=true`,
        });
        if (error) throw error;
        toast.success('Password reset link sent to your email!');
        setIsForgotPassword(false);
      } else if (isSignUp) {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: fullName,
              org_name: orgName,
            }
          }
        });
        if (error) throw error;
        toast.success('Signup successful! Check your email for confirmation.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
        toast.success('Signed in successfully!');
      }
    } catch (error: any) {
      toast.error(error.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/`,
      }
    });
    if (error) toast.error(error.message);
  };

  return (
    <div className="flex h-screen w-full items-center justify-center bg-background p-4">
      <div className="bg-surface p-8 rounded-2xl shadow-xl w-full max-w-md relative z-10 border border-outline/20">
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4">
            <div className="h-12 w-12 bg-primary-container text-on-primary-container rounded-lg flex items-center justify-center">
              <Package size={24} />
            </div>
          </div>
          <h2 className="text-3xl font-bold text-on-surface mb-2">
            {isForgotPassword ? 'Reset Password' : isSignUp ? 'Create an Account' : 'Welcome Back'}
          </h2>
          <p className="text-on-surface-variant">
            {isForgotPassword
              ? 'Enter your email to receive a reset link'
              : isSignUp
              ? 'Start managing your inventory'
              : 'Sign in to access your dashboard'}
          </p>
        </div>

        <form onSubmit={handleAuth} className="space-y-5">
          {!isForgotPassword && isSignUp && (
            <>
              <div>
                <label className="block text-sm font-medium text-on-surface mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 border border-outline-variant rounded-md focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-shadow"
                  placeholder="John Doe"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-on-surface mb-1">
                  Organization Name <span className="text-on-surface-variant text-xs font-normal">(Leave blank if you were invited)</span>
                </label>
                <input
                  type="text"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  className="w-full px-3 py-2 border border-outline-variant rounded-md focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-shadow"
                  placeholder="Acme Corp"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-sm font-medium text-on-surface mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 border border-outline-variant rounded-md focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-shadow"
              placeholder="you@example.com"
            />
          </div>

          {!isForgotPassword && (
            <div>
              <label className="block text-sm font-medium text-on-surface mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-3 rounded-lg border border-outline bg-surface-variant/30 text-on-surface focus:ring-2 focus:ring-primary focus:border-transparent transition-all outline-none"
                placeholder="••••••••"
              />
            </div>
          )}

          {!isForgotPassword && !isSignUp && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setIsForgotPassword(true)}
                className="text-sm font-medium text-primary hover:text-primary-container transition-colors"
              >
                Forgot password?
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-primary hover:bg-primary/90 text-on-primary font-bold py-3 px-4 rounded-lg transition-all transform hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-70 disabled:cursor-not-allowed shadow-md"
          >
            {loading ? 'Processing...' : isForgotPassword ? 'Send Reset Link' : isSignUp ? 'Sign Up' : 'Sign In'}
          </button>
        </form>

          {!isForgotPassword && (
            <>
              <div className="mt-6 flex items-center justify-between">
                <span className="border-b border-outline w-1/5 lg:w-1/4"></span>
                <span className="text-xs text-center text-on-surface-variant uppercase font-medium">Or continue with</span>
                <span className="border-b border-outline w-1/5 lg:w-1/4"></span>
              </div>

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="mt-6 w-full flex items-center justify-center gap-3 bg-surface hover:bg-surface-variant text-on-surface font-medium py-3 px-4 rounded-lg border border-outline transition-all"
              >
                <FcGoogle className="text-xl" />
                Sign in with Google
              </button>
            </>
          )}

          <div className="mt-8 text-center text-sm text-on-surface-variant">
            {isForgotPassword ? (
              <button
                type="button"
                onClick={() => setIsForgotPassword(false)}
                className="text-primary hover:text-primary-container font-semibold transition-colors"
              >
                Back to Sign In
              </button>
            ) : isSignUp ? (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => setIsSignUp(false)}
                  className="text-primary hover:text-primary-container font-semibold transition-colors"
                >
                  Sign In
                </button>
              </>
            ) : (
              <>
                Don't have an account?{' '}
                <button
                  type="button"
                  onClick={() => setIsSignUp(true)}
                  className="text-primary hover:text-primary-container font-semibold transition-colors"
                >
                  Sign Up
                </button>
              </>
            )}
          </div>
      </div>
    </div>
  );
};
