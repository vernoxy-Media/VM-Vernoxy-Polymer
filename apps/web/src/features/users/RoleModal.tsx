import React, { useEffect, useState } from 'react';
import { AlertCircle, Lock } from 'lucide-react';
import { RoleRecord } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Modal } from '../../components/ui/Modal';
import { getBuiltInMatrix } from '../../lib/permissions';

interface RoleModalProps {
  isOpen: boolean;
  onClose: () => void;
  roleToEdit: RoleRecord | null;
  /** Called after a NEW role is created so the caller can take the Admin to its permissions. */
  onCreated?: (role: RoleRecord) => void;
}

const inputCls =
  'w-full bg-white px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 disabled:bg-slate-50 disabled:text-slate-500';

export const RoleModal: React.FC<RoleModalProps> = ({ isOpen, onClose, roleToEdit, onCreated }) => {
  const { roles, saveRole } = useAuth();
  const { showSuccess } = useToast();
  const isEditing = Boolean(roleToEdit);
  const isAdminRole = roleToEdit?.name === 'Admin';

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [copyFromId, setCopyFromId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setIsSubmitting(false);
    setCopyFromId('');
    setName(roleToEdit?.name || '');
    setDescription(roleToEdit?.description || '');
  }, [isOpen, roleToEdit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!isEditing && name.trim().length < 2) {
      setErrorMsg('Role name must be at least 2 characters.');
      return;
    }
    setIsSubmitting(true);
    try {
      if (isEditing && roleToEdit) {
        const res = await saveRole({ id: roleToEdit.id, description });
        if (!res.success) {
          setErrorMsg(res.message);
          return;
        }
        showSuccess('Role Updated', `${roleToEdit.name} was updated.`);
        onClose();
        return;
      }

      // New role: optionally start from another role's permissions
      let permissions = {};
      const source = roles.find((r) => r.id === copyFromId);
      if (source) {
        permissions = source.permissions ?? getBuiltInMatrix(source.name);
      }
      const res = await saveRole({ name, description, permissions });
      if (!res.success || !res.role) {
        setErrorMsg(res.message);
        return;
      }
      showSuccess('Role Created', `${res.role.name} was created. Now choose what it can do.`);
      onClose();
      onCreated?.(res.role);
    } catch (err: any) {
      setErrorMsg(err?.message || 'An unexpected error occurred while saving the role.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Edit Role' : 'Add New Role'}
      subtitle={
        isEditing
          ? `Update the description of ${roleToEdit?.name}. Permissions are managed in the Permission Matrix.`
          : 'Create a role, then assign its permissions in the Permission Matrix.'
      }
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-rose-800 text-sm" role="alert">
            <AlertCircle className="w-5 h-5 shrink-0 text-rose-600 mt-0.5" />
            <div className="flex-1 font-medium">{errorMsg}</div>
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5" htmlFor="role-name">
            Role Name <span className="text-rose-500">*</span>
          </label>
          <div className="relative">
            <input
              id="role-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isEditing}
              maxLength={50}
              placeholder="e.g. Quality Inspector"
              className={inputCls + (isEditing ? ' pr-9' : '')}
              autoFocus={!isEditing}
            />
            {isEditing && <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />}
          </div>
          {isEditing && (
            <p className="text-xs text-slate-500 mt-1">The name cannot be changed because users are linked to it.</p>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5" htmlFor="role-desc">
            Description
          </label>
          <textarea
            id="role-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={isAdminRole}
            rows={3}
            maxLength={250}
            placeholder="What is this role responsible for?"
            className={inputCls}
          />
        </div>

        {!isEditing && (
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5" htmlFor="role-copy">
              Start from
            </label>
            <select id="role-copy" value={copyFromId} onChange={(e) => setCopyFromId(e.target.value)} className={inputCls}>
              <option value="">No permissions (start empty)</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  Copy permissions of {r.name}
                </option>
              ))}
            </select>
            <p className="text-xs text-slate-500 mt-1">You can fine-tune every permission afterwards.</p>
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting || isAdminRole}
            className="h-9 px-4 text-sm font-medium text-white bg-brand-700 hover:bg-brand-800 disabled:opacity-60 disabled:cursor-not-allowed rounded-lg transition cursor-pointer"
          >
            {isSubmitting ? 'Saving…' : isEditing ? 'Save Changes' : 'Create Role'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
