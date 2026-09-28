const Event = require('../models/Event');
const EventRegistration = require('../models/EventRegistration');
const OrganizationMembership = require('../models/OrganizationMembership');
const Post = require('../models/Post');
const User = require('../models/User');
const { createAppNotification } = require('../services/notificationService');
const mongoose = require('mongoose');

const isDbConnected = () => mongoose.connection.readyState === 1;

// Helper to verify if user can manage an organization
const isOrgAdminOrLead = async (userId, orgId) => {
  if (!orgId) return false;
  const membership = await OrganizationMembership.findOne({
    organization: orgId,
    user: userId,
    status: 'active',
    role: { $in: ['admin', 'president', 'lead', 'head', 'moderator'] }
  });
  return !!membership;
};

// @desc    Create a new Event
// @route   POST /api/events
const createEvent = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const {
      title,
      description,
      coverImage,
      organizer,
      organization,
      postedAsType = 'user',
      postedAsName = '',
      eventType = 'other',
      startDate,
      endDate,
      location,
      isOnline = false,
      meetingUrl = '',
      visibility = 'institution',
      department = '',
      capacity = 0,
      registrationDeadline = null,
      status = 'published'
    } = req.body;

    if (!title || !description || !startDate || !endDate || !location) {
      return res.status(400).json({ success: false, message: 'Title, description, start date, end date, and location are required.' });
    }

    const startObj = new Date(startDate);
    const endObj = new Date(endDate);
    if (isNaN(startObj.getTime()) || isNaN(endObj.getTime())) {
      return res.status(400).json({ success: false, message: 'Valid start date and end date are required.' });
    }
    if (endObj <= startObj) {
      return res.status(400).json({ success: false, message: 'Event end time must be after start time.' });
    }

    // Check organization authorization if posting as organization
    if (postedAsType === 'organization') {
      if (!organization) {
        return res.status(400).json({ success: false, message: 'Organization ID is required when posting as an organization.' });
      }
      const canPost = req.user.role === 'admin' || (await isOrgAdminOrLead(req.user._id, organization));
      if (!canPost) {
        return res.status(403).json({ success: false, message: 'Access denied. You must be an organization leader or admin to post on behalf of an organization.' });
      }
    }

    const newEvent = new Event({
      title,
      description,
      coverImage: coverImage || '',
      organizer: organizer || req.user.fullName,
      organization: organization || null,
      postedAsType,
      postedAsName: postedAsName || (postedAsType === 'organization' ? 'Organization' : req.user.fullName),
      createdBy: req.user._id,
      eventType,
      startDate: startObj,
      endDate: endObj,
      location,
      isOnline: Boolean(isOnline),
      meetingUrl: meetingUrl || '',
      visibility,
      department: department || req.user.department || '',
      capacity: Number(capacity) || 0,
      registrationDeadline: registrationDeadline ? new Date(registrationDeadline) : null,
      status
    });

    await newEvent.save();

    // Automatically create a feed post for the event if published
    if (status === 'published') {
      try {
        const feedPost = new Post({
          author: req.user._id,
          authorName: req.user.fullName || 'Campus Member',
          authorHandle: req.user.handle || req.user.username || 'campus_member',
          authorRole: req.user.role || 'student',
          authorAvatar: req.user.avatarUrl || '',
          content: `📅 New Event: ${title}\n\n${description.slice(0, 250)}${description.length > 250 ? '...' : ''}`,
          postType: 'event',
          tag: 'Event',
          visibility,
          department: department || req.user.department || '',
          postedAsType,
          postedAsName: newEvent.postedAsName,
          organization: organization || null,
          createdBy: req.user._id,
          event: {
            title,
            description,
            date: startObj.toLocaleDateString(),
            startTime: startObj.toLocaleTimeString(),
            endTime: endObj.toLocaleTimeString(),
            startDate: startObj,
            endDate: endObj,
            status: 'upcoming',
            location,
            organizer: newEvent.organizer,
            image: coverImage || '',
            interestedUsers: []
          }
        });
        await feedPost.save();
        newEvent.associatedPost = feedPost._id;
        await newEvent.save();

        // Notify followers of event author (Sections 11 & 12)
        try {
          const authorUser = await User.findById(req.user._id).select('followers fullName');
          if (authorUser && authorUser.followers && authorUser.followers.length > 0) {
            for (const fId of authorUser.followers) {
              if (fId.toString() === req.user._id.toString()) continue;
              await createAppNotification({
                recipient: fId,
                sender: req.user._id,
                type: 'EVENT',
                title: 'New Event from Following',
                content: `${req.user.fullName} published an event: "${title}"`,
                link: `/events/${newEvent._id}`,
                entityType: 'event',
                entityId: newEvent._id.toString(),
                eventKey: `follower-event-${newEvent._id}-${fId.toString()}`
              });
            }
          }
        } catch (fErr) {
          console.warn('Error notifying followers of event:', fErr.message);
        }
      } catch (postErr) {
        console.warn('Could not auto-create feed post for event:', postErr.message);
      }
    }

    return res.status(201).json({
      success: true,
      message: 'Event created successfully.',
      event: newEvent
    });
  } catch (error) {
    console.error('Error creating event:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get all events with filters & pagination
// @route   GET /api/events
const getEvents = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const {
      search,
      eventType,
      status = 'published',
      visibility,
      organization,
      tab = 'upcoming',
      page = 1,
      limit = 20
    } = req.query;

    let query = {};

    if (status && status !== 'all') {
      query.status = status;
    }

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    if (tab === 'today') {
      query.startDate = { $lte: endOfToday };
      query.endDate = { $gte: startOfToday };
      if (!status || status === 'published') {
        query.status = { $nin: ['archived', 'cancelled'] };
      }
    } else if (tab === 'upcoming') {
      query.endDate = { $gte: now };
      if (!status || status === 'published') {
        query.status = { $nin: ['archived', 'cancelled'] };
      }
    } else if (tab === 'past') {
      query.endDate = { $lt: now };
    } else if (tab === 'my_organized') {
      query.createdBy = req.user._id;
      delete query.status;
    } else if (tab === 'my_registered') {
      const userRegs = await EventRegistration.find({
        user: req.user._id,
        status: 'registered'
      }).select('event');
      const registeredEventIds = userRegs.map(r => r.event);
      query._id = { $in: registeredEventIds };
      delete query.status;
    }

    if (search && search.trim()) {
      const term = search.trim();
      query.$or = [
        { title: { $regex: term, $options: 'i' } },
        { description: { $regex: term, $options: 'i' } },
        { location: { $regex: term, $options: 'i' } },
        { organizer: { $regex: term, $options: 'i' } }
      ];
    }

    if (eventType && eventType !== 'all') {
      query.eventType = eventType;
    }

    if (organization) {
      query.organization = organization;
    }

    if (req.user.role !== 'admin' && tab !== 'my_organized') {
      query.visibility = { $in: ['institution', 'public', 'department', 'organization'] };
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const total = await Event.countDocuments(query);
    const events = await Event.find(query)
      .sort({ startDate: tab === 'past' ? -1 : 1 })
      .skip(skip)
      .limit(limitNum)
      .populate('createdBy', 'fullName handle avatarUrl role department')
      .populate('organization', 'name logo orgType');

    // Enrich events with current user registration status
    let userRegIds = new Set();
    if (req.user && events.length > 0) {
      const eventIds = events.map(e => e._id);
      const userRegs = await EventRegistration.find({
        event: { $in: eventIds },
        user: req.user._id,
        status: 'registered'
      }).select('event').lean();
      userRegIds = new Set(userRegs.map(r => r.event.toString()));
    }

    const enrichedEvents = events.map(evt => {
      const eObj = evt.toObject ? evt.toObject() : evt;
      return {
        ...eObj,
        isRegistered: userRegIds.has(evt._id.toString())
      };
    });

    return res.status(200).json({
      success: true,
      count: enrichedEvents.length,
      total,
      page: pageNum,
      pages: Math.ceil(total / limitNum),
      events: enrichedEvents
    });
  } catch (error) {
    console.error('Error fetching events:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get single Event by ID
// @route   GET /api/events/:id
const getEventById = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const event = await Event.findById(req.params.id)
      .populate('createdBy', 'fullName handle avatarUrl role department email')
      .populate('organization', 'name logo orgType description');

    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found.' });
    }

    const userReg = await EventRegistration.findOne({
      event: event._id,
      user: req.user._id
    });

    const userRegistration = {
      isRegistered: userReg ? userReg.status === 'registered' : false,
      status: userReg ? userReg.status : null,
      registeredAt: userReg ? userReg.registeredAt : null
    };

    const isOrganizer = event.createdBy._id.toString() === req.user._id.toString();
    const isOrgAdmin = event.organization
      ? await isOrgAdminOrLead(req.user._id, event.organization._id)
      : false;
    const canManage = isOrganizer || isOrgAdmin || req.user.role === 'admin';

    return res.status(200).json({
      success: true,
      event,
      userRegistration,
      canManage
    });
  } catch (error) {
    console.error('Error fetching event by ID:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update an Event
// @route   PUT /api/events/:id
const updateEvent = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const event = await Event.findById(req.params.id);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found.' });
    }

    const isOrganizer = event.createdBy.toString() === req.user._id.toString();
    const isOrgAdmin = event.organization ? await isOrgAdminOrLead(req.user._id, event.organization) : false;
    if (!isOrganizer && !isOrgAdmin && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Access denied. You do not have permission to update this event.' });
    }

    const {
      title,
      description,
      coverImage,
      organizer,
      eventType,
      startDate,
      endDate,
      location,
      isOnline,
      meetingUrl,
      visibility,
      capacity,
      registrationDeadline,
      status
    } = req.body;

    if (title) event.title = title;
    if (description) event.description = description;
    if (coverImage !== undefined) event.coverImage = coverImage;
    if (organizer) event.organizer = organizer;
    if (eventType) event.eventType = eventType;
    if (startDate) event.startDate = new Date(startDate);
    if (endDate) event.endDate = new Date(endDate);
    if (location) event.location = location;
    if (isOnline !== undefined) event.isOnline = Boolean(isOnline);
    if (meetingUrl !== undefined) event.meetingUrl = meetingUrl;
    if (visibility) event.visibility = visibility;
    if (capacity !== undefined) event.capacity = Number(capacity);
    if (registrationDeadline !== undefined) {
      event.registrationDeadline = registrationDeadline ? new Date(registrationDeadline) : null;
    }

    const previousStatus = event.status;
    if (status) event.status = status;

    await event.save();

    if (status === 'cancelled' && previousStatus !== 'cancelled') {
      const registrations = await EventRegistration.find({ event: event._id, status: 'registered' });
      for (const reg of registrations) {
        try {
          await createAppNotification({
            recipient: reg.user,
            sender: req.user._id,
            type: 'EVENT_CANCELLED',
            title: 'Event Cancelled',
            content: `The event "${event.title}" has been cancelled.`,
            link: `/events/${event._id}`,
            entityType: 'event',
            entityId: event._id.toString()
          });
        } catch (notifErr) {
          console.warn('Event cancelled notification error:', notifErr.message);
        }
      }
    } else {
      const registrations = await EventRegistration.find({ event: event._id, status: 'registered' });
      if (registrations.length > 0) {
        for (const reg of registrations) {
          try {
            await createAppNotification({
              recipient: reg.user,
              sender: req.user._id,
              type: 'EVENT_UPDATED',
              title: 'Event Details Updated',
              content: `The details for "${event.title}" have been updated.`,
              link: `/events/${event._id}`,
              entityType: 'event',
              entityId: event._id.toString()
            });
          } catch (notifErr) {
            console.warn('Event update notification error:', notifErr.message);
          }
        }
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Event updated successfully.',
      event
    });
  } catch (error) {
    console.error('Error updating event:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Cancel an Event
// @route   DELETE /api/events/:id
const cancelEvent = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const event = await Event.findById(req.params.id);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found.' });
    }

    const isOrganizer = event.createdBy.toString() === req.user._id.toString();
    const isOrgAdmin = event.organization ? await isOrgAdminOrLead(req.user._id, event.organization) : false;
    if (!isOrganizer && !isOrgAdmin && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Access denied. You do not have permission to cancel this event.' });
    }

    event.status = 'cancelled';
    await event.save();

    const registrations = await EventRegistration.find({ event: event._id, status: 'registered' });
    for (const reg of registrations) {
      try {
        await createAppNotification({
          recipient: reg.user,
          sender: req.user._id,
          type: 'EVENT_CANCELLED',
          title: 'Event Cancelled',
          content: `The event "${event.title}" has been cancelled by the organizer.`,
          link: `/events/${event._id}`,
          entityType: 'event',
          entityId: event._id.toString()
        });
      } catch (notifErr) {
        console.warn('Event cancelled notification error:', notifErr.message);
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Event cancelled successfully.',
      event
    });
  } catch (error) {
    console.error('Error cancelling event:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Register / RSVP for an Event
// @route   POST /api/events/:id/register
const registerForEvent = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const event = await Event.findById(req.params.id);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found.' });
    }

    if (event.status !== 'published') {
      return res.status(400).json({ success: false, message: `Cannot register for event with status '${event.status}'.` });
    }

    if (event.registrationDeadline && new Date() > new Date(event.registrationDeadline)) {
      return res.status(400).json({ success: false, message: 'Registration deadline has passed.' });
    }

    if (event.capacity > 0 && event.attendeesCount >= event.capacity) {
      return res.status(400).json({ success: false, message: 'Event is at full capacity.' });
    }

    let registration = await EventRegistration.findOne({
      event: event._id,
      user: req.user._id
    });

    if (registration && registration.status === 'registered') {
      return res.status(400).json({ success: false, message: 'Already registered for this event.' });
    }

    if (registration) {
      registration.status = 'registered';
      registration.registeredAt = new Date();
      await registration.save();
    } else {
      registration = new EventRegistration({
        event: event._id,
        user: req.user._id,
        status: 'registered'
      });
      await registration.save();
    }

    const activeCount = await EventRegistration.countDocuments({ event: event._id, status: 'registered' });
    event.attendeesCount = activeCount;
    await event.save();

    try {
      await createAppNotification({
        recipient: req.user._id,
        sender: event.createdBy,
        type: 'EVENT_REGISTRATION_CONFIRMATION',
        title: 'Event Registration Confirmed',
        content: `You have successfully registered for "${event.title}".`,
        link: `/events/${event._id}`,
        entityType: 'event',
        entityId: event._id.toString()
      });
    } catch (notifErr) {
      console.warn('Registration notification error:', notifErr.message);
    }

    return res.status(200).json({
      success: true,
      message: 'Successfully registered for event.',
      registration,
      attendeesCount: event.attendeesCount
    });
  } catch (error) {
    console.error('Error registering for event:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Cancel RSVP / Registration for an Event
// @route   POST /api/events/:id/cancel-registration
const cancelRegistration = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const event = await Event.findById(req.params.id);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found.' });
    }

    const registration = await EventRegistration.findOne({
      event: event._id,
      user: req.user._id,
      status: 'registered'
    });

    if (!registration) {
      return res.status(400).json({ success: false, message: 'No active registration found for this event.' });
    }

    registration.status = 'cancelled';
    await registration.save();

    const activeCount = await EventRegistration.countDocuments({ event: event._id, status: 'registered' });
    event.attendeesCount = activeCount;
    await event.save();

    try {
      await createAppNotification({
        recipient: req.user._id,
        sender: event.createdBy,
        type: 'EVENT_REGISTRATION_CANCELLED',
        title: 'Registration Cancelled',
        content: `Your registration for "${event.title}" has been cancelled.`,
        link: `/events/${event._id}`,
        entityType: 'event',
        entityId: event._id.toString()
      });
    } catch (notifErr) {
      console.warn('Cancellation notification error:', notifErr.message);
    }

    return res.status(200).json({
      success: true,
      message: 'Registration cancelled successfully.',
      attendeesCount: event.attendeesCount
    });
  } catch (error) {
    console.error('Error cancelling registration:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get Event Registrations (Attendees List)
// @route   GET /api/events/:id/registrations
const getEventRegistrations = async (req, res) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database connecting...' });
    }

    const event = await Event.findById(req.params.id);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found.' });
    }

    const isOrganizer = event.createdBy.toString() === req.user._id.toString();
    const isOrgAdmin = event.organization ? await isOrgAdminOrLead(req.user._id, event.organization) : false;
    const isSystemAdmin = req.user.role === 'admin';

    if (!isOrganizer && !isOrgAdmin && !isSystemAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. Only event creators or organization admins can view registrations.'
      });
    }

    const registrations = await EventRegistration.find({ event: event._id })
      .populate('user', 'fullName handle avatarUrl role department email')
      .sort({ registeredAt: -1 });

    return res.status(200).json({
      success: true,
      count: registrations.length,
      registrations
    });
  } catch (error) {
    console.error('Error fetching event registrations:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  createEvent,
  getEvents,
  getEventById,
  updateEvent,
  cancelEvent,
  registerForEvent,
  cancelRegistration,
  getEventRegistrations
};

