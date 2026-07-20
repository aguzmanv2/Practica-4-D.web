import User from '../models/User.js';
import { AppError } from '../errors/AppError.js';
import { OAuth2Client } from 'google-auth-library';
import { ROLES } from '../constants/roles.js';
import { generateToken } from './token.service.js';

const sanitizeUser = (user) => user.toJSON();
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const buildGoogleName = (payload = {}) => {
  const givenName = String(payload.given_name || '').trim();
  const familyName = String(payload.family_name || '').trim();
  const fullName = String(payload.name || '').trim();

  if (givenName || familyName) {
    return {
      nombre: givenName || fullName || 'Usuario',
      apellido: familyName || 'Google'
    };
  }

  const nameParts = fullName.split(' ').filter(Boolean);
  return {
    nombre: nameParts.shift() || 'Usuario',
    apellido: nameParts.length > 0 ? nameParts.join(' ') : 'Google'
  };
};

export const registerUser = async (payload) => {
  const normalizedEmail = String(payload.correo || '').trim().toLowerCase();
  const normalizedCedula = String(payload.cedula || '').trim();

  payload.authProvider = 'local';
  delete payload.googleId;
  payload.correo = normalizedEmail;
  payload.cedula = normalizedCedula;
  payload.email = normalizedEmail;

  const cedulaExists = await User.findOne({ cedula: payload.cedula });
  if (cedulaExists) {
    throw new AppError('Cedula ya registrada', 409);
  }

  const existingUser = await User.findOne({ correo: payload.correo });

  if (existingUser) {
    throw new AppError('Correo ya registrado', 409);
  }

  const user = await User.create(payload);
  const token = generateToken(user);

  return {
    token,
    user: sanitizeUser(user)
  };
};

export const loginUser = async ({ identificador, password }) => {
  const normalizedIdentifier = String(identificador || '').trim().toLowerCase();
  const isEmail = normalizedIdentifier.includes('@');
  const query = isEmail
    ? { $or: [{ correo: normalizedIdentifier }, { email: normalizedIdentifier }] }
    : { cedula: normalizedIdentifier };

  const user = await User.findOne(query).select('+password');

  if (!user || !user.estado || user.authProvider === 'google' || !user.password) {
    throw new AppError('Credenciales invalidas', 401);
  }

  const isPasswordValid = await user.comparePassword(password);

  if (!isPasswordValid) {
    throw new AppError('Credenciales invalidas', 401);
  }

  const token = generateToken(user);

  return {
    token,
    user: sanitizeUser(user)
  };
};

export const googleLogin = async ({ credential }) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;

  if (!clientId) {
    throw new AppError('Google no esta configurado en el servidor', 500);
  }

  const ticket = await googleClient.verifyIdToken({
    idToken: credential,
    audience: clientId
  });

  const googlePayload = ticket.getPayload();

  if (!googlePayload?.sub || !googlePayload?.email) {
    throw new AppError('No se pudo validar la cuenta de Google', 401);
  }

  const correo = String(googlePayload.email).trim().toLowerCase();
  const googleId = String(googlePayload.sub).trim();
  const { nombre, apellido } = buildGoogleName(googlePayload);
  const existingUser = await User.findOne({
    $or: [{ googleId }, { correo }]
  }).select('+password');

  let user = existingUser;

  if (!user) {
    user = await User.create({
      authProvider: 'google',
      googleId,
      cedula: undefined,
      nombre,
      apellido,
      correo,
      email: correo,
      rol: ROLES.PACIENTE,
      estado: true
    });
  } else {
    const shouldUpdateGoogleLink =
      !user.googleId ||
      user.googleId !== googleId ||
      user.correo !== correo ||
      user.email !== correo;

    if (shouldUpdateGoogleLink) {
      user.googleId = googleId;
      user.correo = correo;
      user.email = correo;
      user.nombre = user.nombre || nombre;
      user.apellido = user.apellido || apellido;

      if (!user.authProvider || user.authProvider === 'local') {
        user.authProvider = user.password ? 'local' : 'google';
      }

      await user.save();
    }
  }

  if (!user.estado) {
    throw new AppError('Credenciales invalidas', 401);
  }

  const token = generateToken(user);

  return {
    token,
    user: sanitizeUser(user)
  };
};
