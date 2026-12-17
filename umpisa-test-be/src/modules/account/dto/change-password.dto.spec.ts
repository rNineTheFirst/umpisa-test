import { validate } from 'class-validator';
import { ChangePasswordDto } from './change-password.dto';

async function messages(newPassword: string, currentPassword = 'old') {
  const dto = new ChangePasswordDto();
  dto.currentPassword = currentPassword;
  dto.newPassword = newPassword;
  const errors = await validate(dto);
  return errors.flatMap((e) => Object.values(e.constraints ?? {}));
}

describe('ChangePasswordDto newPassword', () => {
  it('accepts a password with all the required kinds', async () => {
    expect(await messages('Abcdef1!')).toEqual([]);
    expect(await messages('pässWörd9 ')).toEqual([]); // space is special; non-ASCII letters count
  });

  it.each([
    ['Ab1!', 'longer than or equal to 8'],
    ['ABCDEFG1!', 'lowercase'],
    ['abcdefg1!', 'uppercase'],
    ['Abcdefgh!', 'number'],
    ['Abcdefg12', 'special'],
  ])('rejects %s', async (password, part) => {
    const result = await messages(password);
    expect(result.some((m) => m.includes(part))).toBe(true);
  });

  it('rejects more than 4096 UTF-8 bytes', async () => {
    const result = await messages('Aa1!' + 'a'.repeat(4093));
    expect(result.length).toBeGreaterThan(0);
  });

  it('still only requires a non-empty current password', async () => {
    expect(await messages('Abcdef1!', 'x')).toEqual([]);
    expect((await messages('Abcdef1!', '')).length).toBeGreaterThan(0);
  });
});
