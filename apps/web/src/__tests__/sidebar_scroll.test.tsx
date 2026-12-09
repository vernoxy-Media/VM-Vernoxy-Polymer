import React, { useState } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider } from '../context/AuthContext';
import { ErpProvider } from '../context/ErpContext';
import { Sidebar, ActiveTab } from '../components/layout/Sidebar';

vi.mock('../services/api/usersApi', () => ({
  usersApi: { seedUsersIfEmpty: async () => {}, getUsers: async () => [], authenticate: async () => ({ success: false }), createUser: async () => null }
}));

afterEach(cleanup);

describe('Sidebar', () => {
  it('keeps the same menu buttons after a click, so the scroll position does not jump', async () => {
    const Menu = () => {
      const [tab, setTab] = useState<ActiveTab>('master-data');
      return <Sidebar activeTab={tab} onSelectTab={setTab} />;
    };
    render(
      <ToastProvider>
        <AuthProvider>
          <ErpProvider>
            <Menu />
          </ErpProvider>
        </AuthProvider>
      </ToastProvider>
    );
    await act(async () => {});

    const audit = screen.getByRole('button', { name: 'Audit Trail' });
    const dashboard = screen.getByRole('button', { name: 'Dashboard' });
    fireEvent.click(audit);

    expect(screen.getByRole('button', { name: 'Audit Trail' })).toBe(audit);
    expect(screen.getByRole('button', { name: 'Dashboard' })).toBe(dashboard);
    expect(audit.getAttribute('aria-current')).toBe('page'); // the highlight still follows the screen
  });
});
