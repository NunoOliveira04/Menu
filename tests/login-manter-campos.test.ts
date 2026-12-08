import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = readFileSync(resolve(__dirname, '..', 'src/components/auth/auth-forms.tsx'), 'utf8');

describe('Login do painel: os campos não se apagam quando o login falha', () => {
  it('envia à mão (onSubmit + startTransition), sem o reset automático de action=', () => {
    expect(source).toContain('onSubmit={handleSubmit}');
    expect(source).toContain('startTransition(() => formAction(formData))');
    expect(source).not.toContain('action={formAction}');
  });

  it('seleciona a palavra-passe depois de um erro, para escrever outra de seguida', () => {
    expect(source).toContain('ref={passwordRef}');
    expect(source).toContain('passwordRef.current?.select()');
  });
});
