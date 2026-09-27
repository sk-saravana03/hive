// Media and File Upload Validation Middleware for Hive

const ALLOWED_MIME_TYPES = {
  image: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
  video: ['video/mp4', 'video/webm', 'video/quicktime'],
  document: [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
};

const MAX_FILE_SIZES = {
  image: 5 * 1024 * 1024, // 5 MB
  video: 25 * 1024 * 1024, // 25 MB
  document: 10 * 1024 * 1024 // 10 MB
};

const BLOCKED_EXTENSIONS = [
  '.exe', '.bat', '.sh', '.cmd', '.js', '.php', '.vbs', '.scr', '.msi', '.jar', '.com', '.pif'
];

/**
 * Sanitizes a file name to prevent path traversal and unsafe character execution
 * @param {string} fileName 
 * @returns {string}
 */
const sanitizeFileName = (fileName) => {
  if (!fileName) return `file_${Date.now()}`;
  return fileName
    .replace(/(\.\.[\/\\])+/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .substring(0, 100);
};

/**
 * Validates media payload
 */
const validateMediaPayload = (req, res, next) => {
  const { dataUrl, originalName, mimeType, mediaType } = req.body;

  if (!dataUrl || !originalName) {
    return res.status(400).json({ success: false, message: 'Media data and file name are required.' });
  }

  // 1. Check for malicious extensions
  const lowerName = originalName.toLowerCase();
  const isBlocked = BLOCKED_EXTENSIONS.some(ext => lowerName.endsWith(ext));
  if (isBlocked) {
    return res.status(400).json({
      success: false,
      message: 'Security Violation: Executable and script file formats are strictly blocked.'
    });
  }

  // 2. Infer mediaType if not specified
  let inferredType = mediaType;
  if (!inferredType) {
    if (mimeType && mimeType.startsWith('image/')) inferredType = 'image';
    else if (mimeType && mimeType.startsWith('video/')) inferredType = 'video';
    else inferredType = 'document';
  }

  // 3. Check allowed MIME types
  const allowedList = ALLOWED_MIME_TYPES[inferredType] || [];
  if (mimeType && !allowedList.includes(mimeType)) {
    return res.status(400).json({
      success: false,
      message: `Invalid format: ${mimeType} is not supported for ${inferredType} uploads.`
    });
  }

  // 4. Calculate approximate size from Data-URI (base64 length * 0.75)
  let calculatedSize = 0;
  if (dataUrl.startsWith('data:')) {
    const base64Data = dataUrl.split(',')[1] || '';
    calculatedSize = Math.round(base64Data.length * 0.75);
  } else {
    calculatedSize = Buffer.byteLength(dataUrl, 'utf8');
  }

  const maxSize = MAX_FILE_SIZES[inferredType] || MAX_FILE_SIZES.image;
  if (calculatedSize > maxSize) {
    const maxMb = maxSize / (1024 * 1024);
    return res.status(400).json({
      success: false,
      message: `File size exceeds the ${maxMb}MB limit for ${inferredType}s.`
    });
  }

  req.validatedMedia = {
    originalName: sanitizeFileName(originalName),
    mimeType: mimeType || (inferredType === 'image' ? 'image/jpeg' : 'video/mp4'),
    mediaType: inferredType,
    fileSize: calculatedSize,
    dataUrl
  };

  next();
};

module.exports = {
  validateMediaPayload,
  sanitizeFileName,
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZES
};
