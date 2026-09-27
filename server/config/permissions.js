// Centralized Permission-Based Access Control (PBAC) Matrix for Hive
// Enforces granular capabilities across existing roles: student, faculty, alumni, department, club, management

const ROLE_PERMISSIONS = {
  student: [
    'post:create_personal',
    'post:delete_own',
    'post:react',
    'post:comment',
    'post:save',
    'post:report',
    'community:create_club',
    'community:join',
    'alumni:request_guidance',
    'message:send_direct',
    'message:channel_chat'
  ],
  staff: [
    'post:create_personal',
    'post:create_department',
    'post:create_announcement',
    'post:delete_own',
    'post:react',
    'post:comment',
    'post:save',
    'community:moderate',
    'alumni:post_opportunity',
    'message:send_direct',
    'message:channel_chat'
  ],
  faculty: [
    'post:create_personal',
    'post:create_department',
    'post:create_announcement',
    'post:delete_own',
    'post:react',
    'post:comment',
    'post:save',
    'community:moderate',
    'alumni:post_opportunity',
    'message:send_direct',
    'message:channel_chat'
  ],
  alumni: [
    'post:create_personal',
    'post:delete_own',
    'post:react',
    'post:comment',
    'post:save',
    'alumni:post_opportunity',
    'alumni:respond_guidance',
    'community:join',
    'message:send_direct',
    'message:channel_chat'
  ],
  department: [
    'post:create_department',
    'post:create_announcement',
    'post:delete_own',
    'community:moderate',
    'alumni:post_opportunity',
    'message:channel_chat'
  ],
  club: [
    'post:create_personal',
    'post:create_club_post',
    'post:delete_own',
    'post:react',
    'post:comment',
    'community:moderate',
    'message:channel_chat'
  ],
  placement: [
    'post:create_placement',
    'post:create_announcement',
    'post:delete_own',
    'alumni:post_opportunity',
    'message:channel_chat'
  ],
  admin: [
    'admin:dashboard',
    'admin:users',
    'admin:organizations',
    'admin:communities',
    'admin:reports',
    'admin:moderation',
    'admin:content',
    'admin:announcements',
    'admin:settings',
    'management:create_department',
    'management:create_club',
    'management:manage_institution',
    'post:create_personal',
    'post:create_department',
    'post:create_announcement',
    'post:create_placement',
    'post:delete_any',
    'post:react',
    'post:comment',
    'post:save',
    'community:moderate',
    'message:send_direct',
    'message:channel_chat'
  ],
  admin: [
    'admin:dashboard',
    'admin:users',
    'admin:organizations',
    'admin:communities',
    'admin:reports',
    'admin:moderation',
    'admin:content',
    'admin:announcements',
    'admin:settings',
    'post:create_personal',
    'post:create_department',
    'post:create_announcement',
    'post:create_placement',
    'post:delete_any',
    'post:react',
    'post:comment',
    'post:save',
    'community:create_department',
    'community:create_club',
    'community:moderate',
    'alumni:post_opportunity',
    'alumni:respond_guidance',
    'alumni:request_guidance',
    'message:send_direct',
    'message:channel_chat'
  ]
};

/**
 * Checks if a given role has a specific permission
 * @param {string} role - User role (e.g. 'student', 'faculty', 'alumni', etc.)
 * @param {string} permission - Permission token to check (e.g. 'community:create_department')
 * @param {string} role - User role (e.g. 'student', 'faculty', 'alumni', 'admin', etc.)
 * @param {string} permission - Permission token to check
 * @returns {boolean}
 */
const hasPermission = (role, permission) => {
  if (!role) return false;
  const userRole = role.toLowerCase();
  if (userRole === 'admin') return true; // Admin has wildcard access to all permissions
  const perms = ROLE_PERMISSIONS[userRole];
  if (!perms) return false;
  return perms.includes(permission);
};

/**
 * Validates whether a user is authorized to moderate a specific community
 * (A lead or assigned moderator can moderate inside their own community hub)
 * @param {Object} user - User object with _id and role
 * @param {Object} community - Community mongoose document
 * @returns {boolean}
 */
const canModerateCommunity = (user, community) => {
  if (!user || !community) return false;
  if (user.role === 'admin') return true; // System Admin override
  const userIdStr = user._id.toString();

  // 1. Is designated community lead
  if (community.lead && community.lead.toString() === userIdStr) {
    return true;
  }

  // 2. Is in community moderators list
  if (Array.isArray(community.moderators)) {
    const isMod = community.moderators.some(m => {
      const modId = m._id ? m._id.toString() : m.toString();
      return modId === userIdStr;
    });
    if (isMod) return true;
  }

  // 3. Faculty / Department creator matching the department
  if ((user.role === 'department' || user.role === 'faculty') && community.department) {
    if (user.department && user.department.toLowerCase() === community.department.toLowerCase()) {
      return true;
    }
  }

  return false;
};

/**
 * Validates whether a user can delete a post
 * Either the author, or a scoped moderator of the community where the post was published
 * @param {Object} user - User object
 * @param {Object} post - Post object
 * @param {Object} [community] - Optional Community document
 * @returns {boolean}
 */
const canDeletePost = (user, post, community = null) => {
  if (!user || !post) return false;
  if (user.role === 'admin') return true; // System Admin override
  const userIdStr = user._id.toString();

  // Author can always delete own post
  const authorIdStr = post.author ? (post.author._id ? post.author._id.toString() : post.author.toString()) : '';
  if (authorIdStr && authorIdStr === userIdStr) {
    return true;
  }

  // Scoped Community moderator can delete posts inside their community
  if (community && canModerateCommunity(user, community)) {
    return true;
  }

  return false;
};

module.exports = {
  ROLE_PERMISSIONS,
  hasPermission,
  canModerateCommunity,
  canDeletePost
};
