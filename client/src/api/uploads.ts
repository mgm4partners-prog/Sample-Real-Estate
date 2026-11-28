import { ApiError, http } from './http';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

export const uploads = {
  /** Uploads one image as multipart field "file". Validates type and size client-side first. */
  image: (file: File) => {
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      return Promise.reject(new ApiError(400, 'INVALID_FILE_TYPE', 'Only JPEG, PNG, WebP or GIF images are allowed.'));
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return Promise.reject(new ApiError(400, 'FILE_TOO_LARGE', 'Images must be 10 MB or smaller.'));
    }
    const form = new FormData();
    form.append('file', file);
    return http.upload<{ url: string }>('/uploads/image', form);
  },
};
