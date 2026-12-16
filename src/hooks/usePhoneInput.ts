'use client';

import { useState } from 'react';

export function usePhoneInput(initialValue = '') {
  const [value, setValue] = useState(initialValue);
  const [warning, setWarning] = useState('');

  const onChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '');
    if (digits.startsWith('55') && digits.length > 11) {
      setWarning('Retire o 55 do início — só DDD + número (o 55 é adicionado automaticamente na chamada)');
    } else {
      setWarning('');
    }
    setValue(raw);
  };

  const reset = (val = '') => {
    setValue(val);
    setWarning('');
  };

  return { value, onChange, warning, setValue: reset };
}
