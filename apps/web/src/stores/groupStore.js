import { create } from 'zustand';
import { groupsApi } from '../services/api';

export const useGroupStore = create((set, get) => ({
  groups: [],
  activeGroup: null,
  loading: false,
  error: null,

  fetchGroups: async () => {
    set({ loading: true, error: null });
    try {
      const groups = await groupsApi.list();
      set({ groups: Array.isArray(groups) ? groups : [], loading: false });
      return groups;
    } catch (err) {
      set({ loading: false, error: err.message || 'Failed to load groups' });
      throw err;
    }
  },

  fetchGroupDetail: async (groupId) => {
    set({ loading: true, error: null });
    try {
      const detail = await groupsApi.getDetail(groupId);
      set({ activeGroup: detail, loading: false });
      return detail;
    } catch (err) {
      set({ loading: false, error: err.message || 'Failed to load group details' });
      throw err;
    }
  },

  createGroup: async (name) => {
    set({ loading: true, error: null });
    try {
      const created = await groupsApi.create({ name });
      set((state) => ({
        groups: [created, ...state.groups],
        loading: false,
      }));
      return created;
    } catch (err) {
      set({ loading: false, error: err.message || 'Failed to create group' });
      throw err;
    }
  },

  joinGroup: async (joinCode) => {
    set({ loading: true, error: null });
    try {
      const res = await groupsApi.join(joinCode);
      await get().fetchGroups().catch(() => {});
      set({ loading: false });
      return res;
    } catch (err) {
      set({ loading: false, error: err.message || 'Failed to submit join request' });
      throw err;
    }
  },

  approveMember: async (groupId, userId, role) => {
    const updated = await groupsApi.approveMember(groupId, userId, role);
    await get().fetchGroupDetail(groupId);
    return updated;
  },

  updateMemberRole: async (groupId, userId, role) => {
    const updated = await groupsApi.updateMemberRole(groupId, userId, role);
    await get().fetchGroupDetail(groupId);
    return updated;
  },

  rotateCode: async (groupId) => {
    const res = await groupsApi.rotateCode(groupId);
    set((state) => ({
      activeGroup:
        state.activeGroup && state.activeGroup.id === groupId
          ? {
              ...state.activeGroup,
              joinCode: res.joinCode,
              formattedJoinCode: res.formattedJoinCode,
            }
          : state.activeGroup,
      groups: state.groups.map((g) =>
        g.id === groupId
          ? { ...g, joinCode: res.joinCode, formattedJoinCode: res.formattedJoinCode }
          : g
      ),
    }));
    return res;
  },

  removeMember: async (groupId, userId) => {
    await groupsApi.removeMember(groupId, userId);
    await get().fetchGroupDetail(groupId);
  },

  clearActiveGroup: () => set({ activeGroup: null }),
  clearError: () => set({ error: null }),
}));
