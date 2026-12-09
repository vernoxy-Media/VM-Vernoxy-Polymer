import React, { useState, useEffect } from 'react';
import { User, UserRole } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Modal } from '../../components/ui/Modal';
import { ShieldCheck, Eye, EyeOff, AlertCircle, KeyRound, User as UserIcon, Mail } from 'lucide-react';

interface UserModalProps {
  isOpen: boolean;
  onClose: () => void;
  userToEdit: User | null;
  onSuccess?: () => void;
}

export const UserModal: React.FC<UserModalProps> = ({
  isOpen,
  onClose,
  userToEdit,
  onSuccess
}) => {
  const { currentUser, availableRoles, saveUser } = useAuth();
  const { showSuccess } = useToast();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole | ''>('');
  const [status, setStatus] = useState<'Active' | 'Inactive' | ''>('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changePassword, setChangePassword] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isEditing = !!userToEdit;
  const isEditingSelf = isEditing && userToEdit.id === currentUser.id;

  useEffect(() => {
    if (isOpen) {
      if (userToEdit) {
        setName(userToEdit.name);
        setEmail(userToEdit.email);
        setRole(userToEdit.role);
        setStatus(userToEdit.status || 'Active');
        setPassword('');
        setConfirmPassword('');
        setChangePassword(false);
      } else {
        setName('');
        setEmail('');
        setRole('');
        setStatus('Active'); // a new account is Active unless changed
        setPassword('');
        setConfirmPassword('');
        setChangePassword(true);
      }
      setShowPassword(false);
      setShowConfirmPassword(false);
      setErrorMsg('');
      setIsSubmitting(false);
    }
  }, [isOpen, userToEdit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName) {
      setErrorMsg('Full name is required.');
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      setErrorMsg('A valid email address is required.');
      return;
    }
    if (!role) {
      setErrorMsg('Assigned role is required.');
      return;
    }
    if (!status) {
      setErrorMsg('Account status is required.');
      return;
    }

    if (!isEditing && (!password || password.length < 8)) {
      setErrorMsg('Password is required and must be at least 8 characters long.');
      return;
    }

    if (!isEditing && password !== confirmPassword) {
      setErrorMsg('Passwords do not match. Please verify Confirm Password.');
      return;
    }

    if (isEditing && changePassword) {
      if (!password || password.length < 8) {
        setErrorMsg('New password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('New passwords do not match. Please verify Confirm Password.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const payload: Partial<User> & { password?: string } = {
        name: cleanName,
        email: cleanEmail,
        role,
        status,
        avatar: cleanName.slice(0, 2).toUpperCase()
      };

      if (isEditing) {
        payload.id = userToEdit.id;
        if (changePassword && password) {
          payload.password = password;
        }
      } else {
        payload.password = password;
      }

      const res = await saveUser(payload);
      if (res.success) {
        showSuccess(
          isEditing ? 'User Updated' : 'User Created',
          isEditing ? `User ${cleanName} was updated successfully.` : `New user ${cleanName} created.`
        );
        onClose();
        if (onSuccess) onSuccess();
      } else {
        setErrorMsg(res.message);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'An unexpected error occurred while saving user.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Edit User' : 'Add New User'}
      subtitle={
        isEditing
          ? `Modify account settings and role for ${userToEdit.name}`
          : 'Create a new employee profile with role-based access'
      }
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} noValidate autoComplete="off" className="space-y-4">
        {/* Fake hidden inputs to prevent browser password autofill from filling user email/password */}
        <input type="text" style={{ display: 'none' }} tabIndex={-1} aria-hidden="true" />
        <input type="password" style={{ display: 'none' }} tabIndex={-1} aria-hidden="true" />

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-rose-800 text-sm">
            <AlertCircle className="w-5 h-5 shrink-0 text-rose-600 mt-0.5" />
            <div className="flex-1 font-medium">{errorMsg}</div>
          </div>
        )}

        {/* Full Name */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Full Name <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
              <UserIcon className="w-4 h-4" />
            </div>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Rajesh Sharma"
              className="w-full pl-9 pr-3.5 bg-white outline-hidden transition px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
            />
          </div>
        </div>

        {/* Email */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Email Address <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
              <Mail className="w-4 h-4" />
            </div>
            <input
              type="email"
              name="user_email_new"
              autoComplete="new-password"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="e.g. user@vernoxypolymers.com"
              className="w-full pl-9 pr-3.5 bg-white outline-hidden transition px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
            />
          </div>
        </div>

        {/* Role & Status Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Assigned Role <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                disabled={isEditingSelf}
                required
                className="w-full pl-9 pr-3 bg-white outline-hidden transition disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
              >
                <option value="" disabled>
                  Select Role...
                </option>
                {(role && !availableRoles.includes(role) ? [...availableRoles, role] : availableRoles).map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            {isEditingSelf && (
              <p className="text-xs text-slate-500 mt-1">You cannot change your own Admin role.</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Account Status <span className="text-rose-500">*</span>
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'Active' | 'Inactive')}
              disabled={isEditingSelf}
              required
              className="w-full bg-white outline-hidden transition disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
            >
              <option value="" disabled>
                Select Status...
              </option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
            {isEditingSelf && (
              <p className="text-xs text-slate-500 mt-1">You cannot deactivate your own account.</p>
            )}
          </div>
        </div>

        {/* Password Section */}
        <div className="pt-2 border-t border-slate-100">
          {isEditing && (
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-medium text-slate-700 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-slate-500" />
                Change Password
              </label>
              <button
                type="button"
                onClick={() => {
                  setChangePassword(!changePassword);
                  setPassword('');
                }}
                className="text-xs font-semibold text-brand-600 hover:text-brand-800 cursor-pointer"
              >
                {changePassword ? 'Cancel password change' : 'Reset password'}
              </button>
            </div>
          )}

          {(!isEditing || changePassword) && (
            <div className="space-y-3.5">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  {isEditing ? 'New Password' : 'Password'}{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="user_password_new"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full pl-3.5 pr-10 bg-white outline-hidden transition px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                    minLength={8}
                    required={!isEditing || changePassword}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-xs text-slate-500 mt-1">Must be at least 8 characters long.</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Confirm {isEditing ? 'New ' : ''}Password{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    name="user_password_confirm"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full pl-3.5 pr-10 bg-white outline-hidden transition px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                    minLength={8}
                    required={!isEditing || changePassword}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                    tabIndex={-1}
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Actions */}
        <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 rounded-xl transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="text-white bg-brand-700 hover:bg-brand-800 transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-2 h-9 px-4 text-sm font-medium rounded-lg"
          >
            {isSubmitting ? (
              <>
                <div className="w-3.5 h-3.5 border border-white border-t-transparent rounded-full animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <span>{isEditing ? 'Update User' : 'Create User'}</span>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
};
