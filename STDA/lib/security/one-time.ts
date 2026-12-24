// The screens use this too, so nothing in here may be secret.

/** How many days a one-time password works. Students get longer: a school may add them all before the summer. */
export const oneTimeDays = (role: string) => (role === 'student' ? 90 : 7)
