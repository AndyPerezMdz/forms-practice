const { createApp } = Vue;

createApp({
  data() {
    return {
      form: {
        username: '',
        email: '',
        password: '',
        passwordConfirm: '',
        captchaAnswer: '',
      },
      captcha: { id: null, question: '', loading: false },
      errors: {
        username: '',
        email: '',
        password: '',
        passwordConfirm: '',
        captcha: '',
      },
      submitMessage: null,
    };
  },
  mounted() {
    this.fetchCaptcha();
  },
  computed: {
    isFormValid() {
      const hasValues =
        this.form.username.length >= 3 &&
        this.form.email.length > 0 &&
        this.form.password.length >= 8 &&
        this.form.passwordConfirm === this.form.password &&
        this.form.captchaAnswer.length > 0 &&
        this.captcha.id;

      const noErrors =
        !this.errors.username &&
        !this.errors.email &&
        !this.errors.password &&
        !this.errors.passwordConfirm &&
        !this.errors.captcha;

      const validPassword = this.isPasswordValid(this.form.password);

      return hasValues && noErrors && validPassword;
    },
  },
  methods: {
    async fetchCaptcha() {
      this.captcha.loading = true;
      this.form.captchaAnswer = '';
      this.errors.captcha = '';
      try {
        const url = `${window.location.origin}/api/captcha`;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!data.id || !data.question) throw new Error('Respuesta inválida');
        this.captcha = { id: data.id, question: data.question, loading: false };
      } catch (err) {
        console.error('Captcha error:', err);
        const msg = err.message || (err.toString && err.toString()) || 'Error desconocido';
        this.captcha = {
          id: null,
          question: `Error: ${msg}. Origen: ${window.location.origin}`,
          loading: false,
        };
      }
    },

    isPasswordValid(password) {
      if (!password) return false;
      const hasUppercase = /[A-Z]/.test(password);
      const hasNumber = /[0-9]/.test(password);
      return password.length >= 8 && hasUppercase && hasNumber;
    },

    validateUsername() {
      const v = this.form.username.trim();
      if (!v) {
        this.errors.username = 'El usuario es obligatorio.';
        return;
      }
      if (v.length < 3) {
        this.errors.username = 'Mínimo 3 caracteres.';
        return;
      }
      this.errors.username = '';
    },

    validateEmail() {
      const v = this.form.email.trim();
      if (!v) {
        this.errors.email = 'El email es obligatorio.';
        return;
      }
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(v)) {
        this.errors.email = 'Email no válido.';
        return;
      }
      this.errors.email = '';
    },

    validatePassword() {
      const p = this.form.password;
      if (!p) {
        this.errors.password = 'La contraseña es obligatoria.';
        return;
      }
      if (p.length < 8) {
        this.errors.password = 'Mínimo 8 caracteres.';
        return;
      }
      if (!/[A-Z]/.test(p)) {
        this.errors.password = 'Debe tener al menos una mayúscula.';
        return;
      }
      if (!/[0-9]/.test(p)) {
        this.errors.password = 'Debe tener al menos un número.';
        return;
      }
      this.errors.password = '';
      this.validatePasswordConfirm();
    },

    validatePasswordConfirm() {
      const p = this.form.password;
      const c = this.form.passwordConfirm;
      if (!c) {
        this.errors.passwordConfirm = 'Confirma la contraseña.';
        return;
      }
      if (p !== c) {
        this.errors.passwordConfirm = 'Las contraseñas no coinciden.';
        return;
      }
      this.errors.passwordConfirm = '';
    },

    async onSubmit() {
      this.validateUsername();
      this.validateEmail();
      this.validatePassword();
      this.validatePasswordConfirm();

      if (!this.isFormValid) {
        this.submitMessage = { success: false, text: 'Revisa los errores del formulario.' };
        return;
      }

      this.submitMessage = null;

      try {
        const res = await fetch('/api/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: this.form.username,
            email: this.form.email,
            password: this.form.password,
            passwordConfirm: this.form.passwordConfirm,
            captchaId: this.captcha.id,
            captchaAnswer: this.form.captchaAnswer,
          }),
        });

        const data = await res.json();

        if (res.ok) {
          this.submitMessage = { success: true, text: data.message };
          this.form = { username: '', email: '', password: '', passwordConfirm: '', captchaAnswer: '' };
          this.errors = { username: '', email: '', password: '', passwordConfirm: '', captcha: '' };
          this.fetchCaptcha();
        } else {
          this.submitMessage = {
            success: false,
            text: data.errors ? data.errors.join(' ') : 'Error en el registro.',
          };
        }
      } catch (err) {
        this.submitMessage = {
          success: false,
          text: 'No se pudo conectar con el servidor. ¿Está en ejecución?',
        };
      }
    },
  },
}).mount('#app');
