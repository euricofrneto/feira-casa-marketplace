import { useState, useEffect, useCallback } from 'react';

export function useCooldown(key: string, cooldownSeconds: number = 60) {
  const [cooldownRemaining, setCooldownRemaining] = useState(0);

  useEffect(() => {
    const storageKey = `cooldown_${key}`;
    const storedTime = localStorage.getItem(storageKey);
    
    if (storedTime) {
      const expirationTime = parseInt(storedTime, 10);
      const now = Date.now();
      
      if (now < expirationTime) {
        setCooldownRemaining(Math.ceil((expirationTime - now) / 1000));
      } else {
        localStorage.removeItem(storageKey);
      }
    }
  }, [key]);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (cooldownRemaining > 0) {
      interval = setInterval(() => {
        setCooldownRemaining((prev) => {
          if (prev <= 1) {
            clearInterval(interval);
            localStorage.removeItem(`cooldown_${key}`);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [cooldownRemaining, key]);

  const triggerCooldown = useCallback(() => {
    const expirationTime = Date.now() + cooldownSeconds * 1000;
    localStorage.setItem(`cooldown_${key}`, expirationTime.toString());
    setCooldownRemaining(cooldownSeconds);
  }, [key, cooldownSeconds]);

  return {
    isCoolingDown: cooldownRemaining > 0,
    cooldownRemaining,
    triggerCooldown
  };
}
