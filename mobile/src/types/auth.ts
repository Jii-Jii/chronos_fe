export type AuthProfile = {
  name: string;
  email: string;
  /** Path of the profile picture on the API, e.g. "/users/me/avatar?v=1". Needs the session token to load. */
  avatarUrl?: string;
  /** False for Google-only accounts, which cannot change their email. */
  hasPassword: boolean;
};

export type AuthRoute =
  | { name: 'Splash' | 'Welcome' | 'SignIn' | 'CreateAccount' | 'Main' }
  | { name: 'ForgotPassword' | 'ResetLinkSent' | 'VerifyEmail'; email: string }
  | { name: 'ResetPassword'; token: string }
  | { name: 'AllSet'; firstName: string };

export type AuthNavigation = {
  push: (route: AuthRoute) => void;
  back: () => void;
  reset: (route: AuthRoute) => void;
  toSignIn: () => void;
};
