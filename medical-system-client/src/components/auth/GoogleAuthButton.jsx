import { GoogleLogin } from '@react-oauth/google';
import api from '../../services/api.js';

const DEFAULT_MESSAGES = {
  login: 'No se pudo iniciar sesion con Google.',
  register: 'No se pudo registrar con Google.'
};

export default function GoogleAuthButton({
  mode = 'login',
  onAuthenticated,
  onError
}) {
  const handleSuccess = async (credentialResponse) => {
    const credential = credentialResponse?.credential;

    if (!credential) {
      onError?.(DEFAULT_MESSAGES[mode]);
      return;
    }

    try {
      const response = await api.post('/auth/google', {
        credential
      });

      const { token, user } = response.data.data;
      await onAuthenticated(token, user);
    } catch (error) {
      const details = error?.response?.data?.details?.errors;
      if (Array.isArray(details) && details.length > 0) {
        onError?.(details[0].msg || DEFAULT_MESSAGES[mode]);
        return;
      }

      onError?.(error?.response?.data?.message || DEFAULT_MESSAGES[mode]);
    }
  };

  return (
    <div className="auth-google-wrap">
      <GoogleLogin
        onSuccess={handleSuccess}
        onError={() => onError?.(DEFAULT_MESSAGES[mode])}
        size="large"
        theme="outline"
        shape="pill"
        text={mode === 'register' ? 'signup_with' : 'signin_with'}
        locale="es"
      />
    </div>
  );
}
