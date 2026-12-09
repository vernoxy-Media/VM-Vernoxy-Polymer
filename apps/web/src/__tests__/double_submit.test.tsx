import React, { useState } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { bootstrap, buildBrdWorld } from './harness';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider } from '../context/AuthContext';
import { ErpProvider } from '../context/ErpContext';
import { BatchDrawer } from '../features/batches/BatchDrawer';

vi.mock('../services/api/usersApi', () => ({
  usersApi: {
    seedUsersIfEmpty: async () => {},
    getUsers: async () => [],
    authenticate: async () => ({ success: false }),
    createUser: async () => null
  }
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
});

/** Opens the drawer and closes it when it reports success, like the Batches screen does */
const Screen: React.FC<{ gradeId: string }> = ({ gradeId }) => {
  const [open, setOpen] = useState(true);
  return <BatchDrawer isOpen={open} onClose={() => setOpen(false)} defaultType="Main" preselectedGradeId={gradeId} />;
};

describe('double-clicking Save', () => {
  it('creates the batch only once', async () => {
    const sys = bootstrap('Admin');
    const w = await buildBrdWorld(sys);
    sys.hook.unmount();

    render(
      <ToastProvider>
        <AuthProvider>
          <ErpProvider>
            <Screen gradeId={w.grade.id} />
          </ErpProvider>
        </AuthProvider>
      </ToastProvider>
    );
    await act(async () => {});
    fireEvent.change(screen.getByPlaceholderText('e.g. 5000'), { target: { value: '1000' } });
    fireEvent.change(screen.getByLabelText('Batch Size'), { target: { value: '500' } });
    const save = screen.getByRole('button', { name: /Save as Draft/ });
    fireEvent.click(save);
    fireEvent.click(save); // the second click of a double-click
    await act(async () => {});

    const saved = JSON.parse(localStorage.getItem('jay_erp_batches_v1') || '[]');
    expect(saved.length).toBe(1);
  });
});
