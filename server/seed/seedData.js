const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

const User = require('../models/User');
const Community = require('../models/Community');
const Post = require('../models/Post');
const Message = require('../models/Message');
const DiscussionQuestion = require('../models/DiscussionQuestion');
const Department = require('../models/Department');
const ChatGroup = require('../models/ChatGroup');
const Organization = require('../models/Organization');
const OrganizationMembership = require('../models/OrganizationMembership');

const connectDB = async () => {
  try {
    const connStr = process.env.MONGO_URI || process.env.MONGODB_URI;
    if (!connStr) {
      console.error('MONGO_URI is missing');
      process.exit(1);
    }
    await mongoose.connect(connStr);
    console.log('MongoDB Connected for Seeding');
  } catch (err) {
    console.error('MongoDB connection failed:', err.message);
    process.exit(1);
  }
};

const seedDatabase = async () => {
  await connectDB();

  console.log('Clearing existing collections for fresh seed...');
  await User.deleteMany({});
  await Community.deleteMany({});
  await Post.deleteMany({});
  await Message.deleteMany({});
  await DiscussionQuestion.deleteMany({});
  await Organization.deleteMany({});
  await OrganizationMembership.deleteMany({});

  const hashedPassword = await bcrypt.hash('password123', 10);

  // 1. CREATE SEED USERS
  console.log('Seeding Demo Users...');

  const usersData = [
    {
      fullName: 'Arjun Kumar',
      firstName: 'Arjun',
      lastName: 'Kumar',
      email: 'arjun@psgcas.ac.in',
      password: hashedPassword,
      role: 'student',
      accountCategory: 'individual',
      department: 'Computer Science',
      rollNo: '23MCS001',
      username: 'arjunkumar',
      phoneNumber: '9876543210',
      titleOrDesignation: 'CS Student & Web Developer',
      bio: 'Full-stack developer passionate about React, Node.js, and cloud computing. Open to project collaborations.',
      skills: ['React', 'Node.js', 'MongoDB', 'Python', 'TypeScript', 'Tailwind CSS'],
      interests: ['Web Development', 'Open Source', 'Competitive Programming'],
      avatarUrl: 'https://api.dicebear.com/7.x/identicon/svg?seed=arjun_kumar',
      professional: {
        githubUrl: 'https://github.com/arjunkumar',
        linkedinUrl: 'https://linkedin.com/in/arjunkumar',
        portfolioUrl: 'https://arjun.dev',
        role: 'Full Stack Intern',
        company: 'TechCorp Solutions'
      },
      education: [
        { institution: 'PSG College of Arts and Science', degree: 'B.Sc Computer Science', year: '2023 - 2026' }
      ]
    },
    {
      fullName: 'Priya Sharma',
      firstName: 'Priya',
      lastName: 'Sharma',
      email: 'priya@psgcas.ac.in',
      password: hashedPassword,
      role: 'student',
      accountCategory: 'individual',
      department: 'Computer Applications',
      rollNo: '23MCA015',
      username: 'priyasharma',
      phoneNumber: '9876543211',
      titleOrDesignation: 'MCA Scholar & ML Researcher',
      bio: 'Machine Learning enthusiast working on NLP and Computer Vision projects. Coding Club Lead.',
      skills: ['Python', 'PyTorch', 'TensorFlow', 'Scikit-Learn', 'FastAPI', 'SQL'],
      interests: ['Artificial Intelligence', 'Data Analytics', 'Robotics'],
      avatarUrl: 'https://api.dicebear.com/7.x/identicon/svg?seed=priya_sharma',
      professional: {
        githubUrl: 'https://github.com/priyasharma',
        linkedinUrl: 'https://linkedin.com/in/priyasharma',
        role: 'AI Research Intern',
        company: 'AI Labs India'
      },
      education: [
        { institution: 'PSG College of Arts and Science', degree: 'MCA Master of Computer Applications', year: '2023 - 2025' }
      ]
    },
    {
      fullName: 'Rohan Sharma',
      firstName: 'Rohan',
      lastName: 'Sharma',
      email: 'rohan@psgcas.ac.in',
      password: hashedPassword,
      role: 'alumni',
      accountCategory: 'individual',
      department: 'Computer Science',
      rollNo: '19MCS042',
      username: 'rohansharma',
      phoneNumber: '9876543212',
      titleOrDesignation: 'Senior Software Engineer at Amazon',
      bio: 'PSG Alumni (Class of 2022). Building distributed backend systems. Happy to mentor students for placements.',
      skills: ['Java', 'Distributed Systems', 'AWS', 'System Design', 'Microservices', 'Docker'],
      interests: ['System Architecture', 'Mentorship', 'Cloud Native'],
      avatarUrl: 'https://api.dicebear.com/7.x/identicon/svg?seed=rohan_sharma',
      professional: {
        githubUrl: 'https://github.com/rohansharma',
        linkedinUrl: 'https://linkedin.com/in/rohansharma',
        role: 'Senior Software Engineer',
        company: 'Amazon Web Services'
      },
      education: [
        { institution: 'PSG College of Arts and Science', degree: 'B.Sc Computer Science', year: '2019 - 2022' }
      ]
    },
    {
      fullName: 'Dr. Ananya Kumar',
      firstName: 'Ananya',
      lastName: 'Kumar',
      email: 'ananya@psgcas.ac.in',
      password: hashedPassword,
      role: 'faculty',
      accountCategory: 'individual',
      department: 'Computer Science',
      rollNo: 'FAC088',
      username: 'drananya',
      phoneNumber: '9876543213',
      titleOrDesignation: 'Associate Professor & HOD CS Dept',
      bio: 'Professor of Computer Science specializing in Database Management, Cybersecurity, and Software Engineering.',
      skills: ['DBMS', 'Cybersecurity', 'Software Engineering', 'Research Methods', 'System Architecture'],
      interests: ['Academic Research', 'Student Guidance', 'Curriculum Design'],
      avatarUrl: 'https://api.dicebear.com/7.x/identicon/svg?seed=ananya_kumar',
      professional: {
        linkedinUrl: 'https://linkedin.com/in/drananyakumar',
        role: 'Associate Professor & HOD',
        company: 'PSG College of Arts and Science'
      },
      education: [
        { institution: 'Indian Institute of Technology Madras', degree: 'Ph.D. in Computer Science', year: '2015' }
      ]
    },
    {
      fullName: 'Dr. S. K. Vignesh',
      firstName: 'Vignesh',
      lastName: 'S. K.',
      email: 'hod.mca@psgcas.ac.in',
      password: hashedPassword,
      role: 'staff',
      accountCategory: 'individual',
      department: 'Computer Applications',
      rollNo: 'STAFF_MCA_01',
      username: 'hodmca',
      phoneNumber: '9876543299',
      titleOrDesignation: 'Associate Professor & HOD - Computer Applications',
      bio: 'Staff member & Head of Department of Computer Applications at PSGCAS. Managing batch allocations, research projects, and industry alliances.',
      skills: ['Department Management', 'Distributed Systems', 'Academic Leadership', 'Cloud Architecture'],
      interests: ['Department Governance', 'Curriculum Excellence', 'Placement Partnerships'],
      avatarUrl: 'https://api.dicebear.com/7.x/identicon/svg?seed=hod_mca'
    },
    {
      fullName: 'Institutional Management Cell',
      firstName: 'Management',
      lastName: 'Cell',
      email: 'management@psgcas.ac.in',
      password: hashedPassword,
      role: 'staff',
      accountCategory: 'individual',
      department: 'Central Administration',
      username: 'management',
      phoneNumber: '9876543000',
      titleOrDesignation: 'PSG College Central Management Official',
      bio: 'Central Academic Governance & Institutional Management Body of PSG College of Arts and Science.',
      avatarUrl: 'https://api.dicebear.com/7.x/identicon/svg?seed=management_psgcas'
    }
  ];

  const createdUsers = await User.create(usersData);
  const arjun = createdUsers[0];
  const priya = createdUsers[1];
  const rohan = createdUsers[2];
  const ananya = createdUsers[3];

  // Establish connections between users
  arjun.followers = [priya._id, rohan._id];
  arjun.following = [priya._id, rohan._id];
  priya.followers = [arjun._id, ananya._id];
  priya.following = [arjun._id, ananya._id];
  rohan.followers = [arjun._id];
  rohan.following = [arjun._id];

  await arjun.save();
  await priya.save();
  await rohan.save();

  const hodMca = createdUsers[4];
  const mgmtUser = createdUsers[5];

  console.log('Seeding Institutional Organizations & Memberships...');

  const mgmtOrg = await Organization.create({
    name: 'PSG CAS Institutional Management',
    code: 'MGMT',
    type: 'management',
    description: 'Central Academic Governance & Institutional Management Body of PSG College of Arts and Science.',
    headOfOrganization: mgmtUser._id,
    isOfficial: true,
    createdBy: mgmtUser._id
  });

  const mcaOrg = await Organization.create({
    name: 'Computer Applications Department',
    code: 'MCA',
    type: 'department',
    description: 'Department of Computer Applications at PSG College of Arts and Science.',
    department: 'Computer Applications',
    headOfOrganization: hodMca._id,
    isOfficial: true,
    createdBy: mgmtUser._id
  });

  const csOrg = await Organization.create({
    name: 'Computer Science Department',
    code: 'CS',
    type: 'department',
    description: 'Department of Computer Science at PSG College of Arts and Science.',
    department: 'Computer Science',
    headOfOrganization: ananya._id,
    isOfficial: true,
    createdBy: mgmtUser._id
  });

  const codingClubOrg = await Organization.create({
    name: 'Coding Club',
    code: 'CC',
    type: 'club',
    description: 'Official Student Coding & Open Source Club of PSGCAS.',
    headOfOrganization: priya._id,
    isOfficial: true,
    createdBy: mgmtUser._id
  });

  await OrganizationMembership.create([
    {
      user: mgmtUser._id,
      organization: mgmtOrg._id,
      role: 'admin',
      permissions: [
        'management:create_department',
        'management:create_club',
        'management:manage_institution',
        'post_as_organization'
      ]
    },
    {
      user: hodMca._id,
      organization: mcaOrg._id,
      role: 'admin',
      permissions: [
        'manage_department',
        'create_department_group',
        'manage_department_group',
        'create_department_post',
        'post_as_organization',
        'manage_department_members'
      ]
    },
    {
      user: priya._id,
      organization: mcaOrg._id,
      role: 'student',
      permissions: ['view_department', 'join_allowed_groups', 'participate_in_groups']
    },
    {
      user: ananya._id,
      organization: csOrg._id,
      role: 'faculty',
      permissions: ['view_department', 'create_department_post', 'participate_in_groups']
    },
    {
      user: priya._id,
      organization: codingClubOrg._id,
      role: 'lead',
      permissions: ['post_as_organization', 'create_department_group', 'manage_department_group']
    },
    {
      user: arjun._id,
      organization: codingClubOrg._id,
      role: 'member',
      permissions: ['view_department', 'participate_in_groups']
    }
  ]);
  await ananya.save();

  // 2. CREATE SEED COMMUNITIES & CLUBS
  console.log('Seeding Communities...');

  const communitiesData = [
    {
      name: 'Computer Science Department',
      slug: 'computer-science-department',
      description: 'Official academic community for B.Sc & M.Sc Computer Science students and faculty at PSGCAS.',
      category: 'department',
      isOfficial: true,
      department: 'Computer Science',
      lead: ananya._id,
      leadName: ananya.fullName,
      leadRole: 'faculty',
      members: [arjun._id, priya._id, rohan._id, ananya._id],
      membersCount: 4,
      avatarUrl: 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=150&h=150&fit=crop'
    },
    {
      name: 'Coding Club PSGCAS',
      slug: 'coding-club',
      description: 'Student-run programming club fostering competitive coding, hackathons, and open source development.',
      category: 'club',
      isOfficial: true,
      department: 'Computer Science',
      lead: priya._id,
      leadName: priya.fullName,
      leadRole: 'student',
      members: [arjun._id, priya._id, rohan._id],
      membersCount: 3,
      avatarUrl: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=150&h=150&fit=crop'
    },
    {
      name: 'Artificial Intelligence & ML Community',
      slug: 'ai-ml-community',
      description: 'Community for AI research, machine learning projects, paper readings, and Kaggle competitions.',
      category: 'interest_group',
      isOfficial: false,
      lead: priya._id,
      leadName: priya.fullName,
      leadRole: 'student',
      members: [arjun._id, priya._id],
      membersCount: 2,
      avatarUrl: 'https://images.unsplash.com/photo-1677442136019-21780efad99a?w=150&h=150&fit=crop'
    },
    {
      name: 'Placement & Career Cell',
      slug: 'placement-community',
      description: 'Career hub for job openings, campus placement drives, interview prep, and alumni mentorship.',
      category: 'department',
      isOfficial: true,
      lead: rohan._id,
      leadName: rohan.fullName,
      leadRole: 'alumni',
      members: [arjun._id, priya._id, rohan._id, ananya._id],
      membersCount: 4,
      avatarUrl: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=150&h=150&fit=crop'
    }
  ];

  await Community.create(communitiesData);

  // 3. CREATE SEED MESSAGES (1-on-1 and Community Group chats)
  console.log('Seeding Messages...');

  const messagesData = [
    // 1-on-1 Arjun <-> Priya
    {
      type: 'direct',
      conversationId: [arjun._id.toString(), priya._id.toString()].sort().join('_'),
      sender: arjun._id,
      recipient: priya._id,
      authorName: arjun.fullName,
      authorRole: arjun.role,
      authorAvatar: arjun.avatarUrl,
      text: 'Hey Priya, are you participating in the upcoming Hackathon this Saturday?'
    },
    {
      type: 'direct',
      conversationId: [arjun._id.toString(), priya._id.toString()].sort().join('_'),
      sender: priya._id,
      recipient: arjun._id,
      authorName: priya.fullName,
      authorRole: priya.role,
      authorAvatar: priya.avatarUrl,
      text: 'Yes Arjun! We are building an AI project with FastAPI and React. Want to join our team?'
    },
    // 1-on-1 Arjun <-> Rohan
    {
      type: 'direct',
      conversationId: [arjun._id.toString(), rohan._id.toString()].sort().join('_'),
      sender: arjun._id,
      recipient: rohan._id,
      authorName: arjun.fullName,
      authorRole: arjun.role,
      authorAvatar: arjun.avatarUrl,
      text: 'Hi Rohan Sir, I saw your Amazon interview guidance post on HIVE. May I ask a few questions about system design?'
    },
    {
      type: 'direct',
      conversationId: [arjun._id.toString(), rohan._id.toString()].sort().join('_'),
      sender: rohan._id,
      recipient: arjun._id,
      authorName: rohan.fullName,
      authorRole: rohan.role,
      authorAvatar: rohan.avatarUrl,
      text: 'Sure Arjun! Glad to help out fellow PSGCAS students. Feel free to ask anytime.'
    },
    // Community Channel: CS Department -> General
    {
      type: 'channel',
      server: 'computer-science-department',
      channel: 'general',
      sender: ananya._id,
      authorName: ananya.fullName,
      authorRole: ananya.role,
      authorAvatar: ananya.avatarUrl,
      text: 'Welcome students to the Computer Science Department portal. Please keep an eye out for final semester project guidelines.'
    },
    {
      type: 'channel',
      server: 'computer-science-department',
      channel: 'placement',
      sender: rohan._id,
      authorName: rohan.fullName,
      authorRole: rohan.role,
      authorAvatar: rohan.avatarUrl,
      text: 'Amazon off-campus recruitment drive for SDE-1 roles is now open for 2025/2026 batches.'
    },
    // Community Channel: Coding Club -> General
    {
      type: 'channel',
      server: 'coding-club',
      channel: 'general',
      sender: priya._id,
      authorName: priya.fullName,
      authorRole: priya.role,
      authorAvatar: priya.avatarUrl,
      text: 'Coding Club weekly challenge is live on LeetCode! Check out the contest link in the description.'
    }
  ];

  await Message.create(messagesData);

  // 4. CREATE STACK OVERFLOW STYLE DISCUSSION QUESTIONS (Isolated from Home posts)
  console.log('Seeding Stack Overflow Discussion Questions...');

  const discussionQuestionsData = [
    {
      title: 'How can I optimize a MongoDB aggregation pipeline query for high volume data?',
      description: 'I am running a `$lookup` and `$unwind` operation on a collection with 500k documents. The query execution time is over 3 seconds. What indexes or pipeline stages should I add to speed it up?',
      tags: ['mongodb', 'database', 'nodejs', 'performance'],
      author: arjun._id,
      authorName: arjun.fullName,
      authorAvatar: arjun.avatarUrl,
      authorRole: arjun.role,
      viewsCount: 142,
      upvotes: [priya._id, rohan._id, ananya._id],
      answersCount: 2,
      answers: [
        {
          author: rohan._id,
          authorName: rohan.fullName,
          authorAvatar: rohan.avatarUrl,
          authorRole: rohan.role,
          content: 'Make sure your `$match` and `$sort` stages are at the VERY BEGINNING of the pipeline before `$lookup`. Also create a compound index on the foreign field key in the referenced collection.',
          upvotes: [arjun._id, priya._id]
        },
        {
          author: priya._id,
          authorName: priya.fullName,
          authorAvatar: priya.avatarUrl,
          authorRole: priya.role,
          content: 'You can also use `$project` right after `$lookup` to drop unnecessary fields before processing `$unwind`.',
          upvotes: [arjun._id]
        }
      ]
    },
    {
      title: 'Why is my React component re-rendering unnecessarily on every parent state update?',
      description: 'I have a large list component in React 18. Every time the parent search input changes, all child item components re-render even though their props did not change.',
      tags: ['react', 'javascript', 'frontend', 'performance'],
      author: priya._id,
      authorName: priya.fullName,
      authorAvatar: priya.avatarUrl,
      authorRole: priya.role,
      viewsCount: 88,
      upvotes: [arjun._id, rohan._id],
      answersCount: 1,
      answers: [
        {
          author: arjun._id,
          authorName: arjun.fullName,
          authorAvatar: arjun.avatarUrl,
          authorRole: arjun.role,
          content: 'Wrap your child list item component in `React.memo()`. Also ensure any function callbacks passed down as props are wrapped in `useCallback()`.',
          upvotes: [priya._id]
        }
      ]
    },
    {
      title: 'How to structure a clean enterprise Node.js Express REST API project?',
      description: 'Looking for industry standards regarding directory structure (controllers, services, middleware, routes, models) and handling async errors gracefully.',
      tags: ['nodejs', 'express', 'backend', 'architecture'],
      author: arjun._id,
      authorName: arjun.fullName,
      authorAvatar: arjun.avatarUrl,
      authorRole: arjun.role,
      viewsCount: 65,
      upvotes: [ananya._id],
      answersCount: 1,
      answers: [
        {
          author: ananya._id,
          authorName: ananya.fullName,
          authorAvatar: ananya.avatarUrl,
          authorRole: ananya.role,
          content: 'A layered architecture (Routes -> Controllers -> Service Layer -> Data Access/Models) separates HTTP handling from business logic. Always use custom error middleware for uniform JSON responses.',
          upvotes: [arjun._id, rohan._id]
        }
      ]
    },
    {
      title: 'Best practices for preparing for SDE Technical Interviews (React & System Design)?',
      description: 'As a final year student applying for campus placements, what topics should I focus on for frontend and system design rounds?',
      tags: ['interview-prep', 'react', 'system-design', 'career'],
      author: priya._id,
      authorName: priya.fullName,
      authorAvatar: priya.avatarUrl,
      authorRole: priya.role,
      viewsCount: 210,
      upvotes: [arjun._id, rohan._id, ananya._id],
      answersCount: 1,
      answers: [
        {
          author: rohan._id,
          authorName: rohan.fullName,
          authorAvatar: rohan.avatarUrl,
          authorRole: rohan.role,
          content: 'Master core JavaScript concepts (closures, event loop, promises, async/await), React hooks & state reconciliation. For system design, understand caching (Redis), DB indexing, and REST vs GraphQL.',
          upvotes: [priya._id, arjun._id]
        }
      ]
    }
  ];

  await DiscussionQuestion.create(discussionQuestionsData);

  // 5. CREATE NORMAL SOCIAL HOME POSTS (Campus updates, hackathons, events, multi-documents, polls)
  console.log('Seeding Normal Social Home Posts...');

  const postsData = [
    {
      author: ananya._id,
      authorName: ananya.fullName,
      authorHandle: 'drananya',
      authorRole: 'faculty',
      authorAvatar: ananya.avatarUrl,
      content: '🎉 Thrilled to announce that @Computer Science Department has been awarded the Best Academic Innovation Trophy for 2026! Congratulations to @Arjun Kumar and all students!',
      tag: 'Campus Achievement',
      postType: 'announcement',
      isOfficial: true,
      department: 'Computer Science',
      visibility: 'institution',
      mediaType: 'image',
      mediaUrl: 'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?w=800&fit=crop',
      mentions: ['drananya', 'arjunkumar'],
      structuredMentions: [
        { targetType: 'community', targetId: 'computer-science-department', displayName: 'Computer Science Department' },
        { targetType: 'user', targetId: arjun._id.toString(), displayName: 'Arjun Kumar' }
      ],
      likes: [arjun._id, priya._id, rohan._id],
      repliesCount: 8,
      viewsCount: 320
    },
    {
      author: arjun._id,
      authorName: arjun.fullName,
      authorHandle: 'arjunkumar',
      authorRole: 'student',
      authorAvatar: arjun.avatarUrl,
      content: '📚 Shared the complete Placement & Semester Exam study resources below! Includes Data Structures Notes, System Design Prep, and DBMS Cheat Sheets. @Priya Sharma @Coding Club PSGCAS check these out!',
      tag: 'Study Resource',
      postType: 'document',
      isOfficial: false,
      department: 'Computer Science',
      visibility: 'institution',
      documents: [
        {
          url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
          filename: 'Data_Structures_Algorithms_Mastery.pdf',
          mimeType: 'application/pdf',
          size: 2450000
        },
        {
          url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
          filename: 'System_Design_Architecture_Guide.docx',
          mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          size: 1840000
        },
        {
          url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
          filename: 'DBMS_SQL_Optimization_Cheatsheet.pptx',
          mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          size: 3100000
        },
        {
          url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
          filename: 'Placement_Company_Question_Bank.xlsx',
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          size: 920000
        }
      ],
      mentions: ['priyasharma'],
      structuredMentions: [
        { targetType: 'user', targetId: priya._id.toString(), displayName: 'Priya Sharma' }
      ],
      likes: [priya._id, rohan._id, ananya._id],
      repliesCount: 6,
      viewsCount: 410
    },
    {
      author: priya._id,
      authorName: priya.fullName,
      authorHandle: 'priyasharma',
      authorRole: 'student',
      authorAvatar: priya.avatarUrl,
      content: 'What technology stack should we prioritize for the upcoming HackPulse 2026 competition?',
      tag: 'Campus Poll',
      postType: 'poll',
      isOfficial: false,
      department: 'Computer Applications',
      visibility: 'institution',
      poll: {
        question: 'What technology stack should we prioritize for the upcoming HackPulse 2026 competition?',
        options: [
          { optionText: 'React + Node.js + MongoDB', votes: [arjun._id, priya._id] },
          { optionText: 'Python + FastAPI + PostgreSQL', votes: [rohan._id] },
          { optionText: 'Next.js + TypeScript + Firebase', votes: [ananya._id] },
          { optionText: 'Flutter + Dart Cross-Platform', votes: [] }
        ],
        allowMultiple: false
      },
      likes: [arjun._id, rohan._id],
      repliesCount: 3,
      viewsCount: 290
    },
    {
      author: priya._id,
      authorName: priya.fullName,
      authorHandle: 'priyasharma',
      authorRole: 'student',
      authorAvatar: priya.avatarUrl,
      content: 'Event: Hive Developer Meetup 2026\n\nJoin us for an exciting afternoon of technical talks, live coding demos, open source project showcases, and student networking!',
      tag: 'Campus Event',
      postType: 'event',
      isOfficial: true,
      department: 'Computer Applications',
      visibility: 'institution',
      event: {
        title: 'Hive Developer Meetup 2026',
        description: 'Join us for an exciting afternoon of technical talks, live coding demos, open source project showcases, and student networking!',
        date: '2026-09-20',
        startTime: '09:00 AM',
        endTime: '05:00 PM',
        location: 'Main Auditorium',
        organizer: 'Priya Sharma',
        interestedUsers: [arjun._id, rohan._id]
      },
      likes: [arjun._id, rohan._id, ananya._id],
      repliesCount: 7,
      viewsCount: 520
    },
    {
      author: rohan._id,
      authorName: rohan.fullName,
      authorHandle: 'rohansharma',
      authorRole: 'alumni',
      authorAvatar: rohan.avatarUrl,
      content: '💼 Amazon SDE Off-Campus Hiring Drive: Special referral links available for PSGCAS graduating seniors (2025/2026 batches). Connect with @Arjun Kumar or send a message on HIVE to get your application submitted.',
      tag: 'Placement Drive',
      postType: 'placement',
      isOfficial: true,
      department: 'Computer Science',
      visibility: 'institution',
      mediaType: 'none',
      mentions: ['arjunkumar'],
      structuredMentions: [
        { targetType: 'user', targetId: arjun._id.toString(), displayName: 'Arjun Kumar' }
      ],
      likes: [arjun._id, priya._id, ananya._id],
      repliesCount: 15,
      viewsCount: 540
    }
  ];

  await Post.create(postsData);

  console.log('✅ HIVE Seed Data successfully created!');
  process.exit(0);
};

seedDatabase();

