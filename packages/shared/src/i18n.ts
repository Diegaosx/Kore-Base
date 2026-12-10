import { Locale } from './types';

export interface Translations {
  brand: {
    name: string;
    version: string;
  };
  auth: {
    signInTitle: string;
    registerTitle: string;
    forgotTitle: string;
    resetTitle: string;
    emailLabel: string;
    emailPlaceholder: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    nameLabel: string;
    namePlaceholder: string;
    departmentLabel: string;
    departmentPlaceholder: string;
    newPasswordLabel: string;
    resetTokenLabel: string;
    resetTokenPlaceholder: string;
    signInButton: string;
    registerButton: string;
    sendRecoveryButton: string;
    confirmResetButton: string;
    forgotPasswordLink: string;
    createAccountLink: string;
    backToSignInLink: string;
    haveResetTokenLink: string;
    quickAccessLabel: string;
    quickAdminButton: string;
    quickClientButton: string;
    recoverySentMessage: string;
    resetSuccessMessage: string;
    mfaTitle: string;
    mfaCodeLabel: string;
    mfaCodePlaceholder: string;
    mfaVerifyButton: string;
    mfaHint: string;
    magicTitle: string;
    magicSendButton: string;
    magicLinkOption: string;
    magicSentMessage: string;
    magicTokenLabel: string;
    magicRedeemButton: string;
    oauthContinueGoogle: string;
    oauthContinueGithub: string;
    oauthDivider: string;
    maintenanceBanner: string;
    registrationDisabledNotice: string;
    slides: {
      title: string;
      description: string;
      metricLabel: string;
      metricValue: string;
    }[];
  };
  nav: {
    dashboard: string;
    workspace: string;
    users: string;
    settings: string;
    profile: string;
    signOut: string;
    roleAdmin: string;
    roleClient: string;
  };
  dashboard: {
    title: string;
    range7d: string;
    range14d: string;
    range30d: string;
    metricUsers: string;
    metricLogins: string;
    metricActions: string;
    metricActiveUsers: string;
    chartUsersTitle: string;
    chartLoginsTitle: string;
    chartActionsTitle: string;
    logsTitle: string;
    logsSearchPlaceholder: string;
    logsFilterAll: string;
    logsColTimestamp: string;
    logsColActor: string;
    logsColAction: string;
    logsColCategory: string;
    logsColResource: string;
    logsColIp: string;
    logsColLatency: string;
    logsColStatus: string;
    logsEmpty: string;
    infraTitle: string;
    infraDatabase: string;
    infraQueueCache: string;
    infraSecurity: string;
    infraLlmTitle: string;
    infraMailTitle: string;
    enqueueJobButton: string;
    testLlmButton: string;
    testWebhookButton: string;
    llmPromptPlaceholder: string;
  };
  users: {
    title: string;
    newUserButton: string;
    searchPlaceholder: string;
    filterAllRoles: string;
    colName: string;
    colEmail: string;
    colRole: string;
    colDepartment: string;
    colStatus: string;
    colLastLogin: string;
    colActions: string;
    statusActive: string;
    statusSuspended: string;
    editButton: string;
    deleteButton: string;
    modalCreateTitle: string;
    modalEditTitle: string;
    saveButton: string;
    cancelButton: string;
    emptyState: string;
  };
  profile: {
    title: string;
    personalDataTitle: string;
    securityPasswordTitle: string;
    sessionTokenTitle: string;
    saveProfileButton: string;
    updatePasswordButton: string;
    currentPasswordLabel: string;
    newPasswordLabel: string;
    languageLabel: string;
    roleLabel: string;
    statusLabel: string;
    userIdLabel: string;
    lastLoginLabel: string;
    createdAtLabel: string;
    savedFeedback: string;
    passwordUpdatedFeedback: string;
    mfaSectionTitle: string;
    mfaEnabledBadge: string;
    mfaDisabledBadge: string;
    mfaAdminRequiredWarning: string;
    mfaStartSetupButton: string;
    mfaManualKeyLabel: string;
    mfaConfirmCodeLabel: string;
    mfaEnableButton: string;
    mfaDisableButton: string;
    mfaBackupCodesTitle: string;
    mfaBackupCodesWarning: string;
    emailVerificationTitle: string;
    emailVerifiedBadge: string;
    emailPendingBadge: string;
    sendVerificationButton: string;
    verifyCodePlaceholder: string;
    confirmVerifyButton: string;
    avatarSectionTitle: string;
    uploadAvatarButton: string;
    removeAvatarButton: string;
    avatarFormatHint: string;
    sessionsTitle: string;
    currentDeviceBadge: string;
    revokeSessionButton: string;
    revokeOtherSessionsButton: string;
    sessionsEmpty: string;
  };
  workspace: {
    title: string;
    orgsTitle: string;
    newOrgNameLabel: string;
    newOrgPlanLabel: string;
    createOrgButton: string;
    membersTitle: string;
    inviteEmailLabel: string;
    inviteRoleLabel: string;
    sendInviteButton: string;
    pendingInvitesTitle: string;
    inviteTokenPlaceholder: string;
    acceptInviteButton: string;
    apiKeysTitle: string;
    newKeyNameLabel: string;
    newKeyScopesLabel: string;
    createKeyButton: string;
    rawKeyWarning: string;
    revokeKeyButton: string;
    apiKeysEmpty: string;
  };
  settings: {
    title: string;
    flagsTitle: string;
    flagRegistration: string;
    flagRegistrationDesc: string;
    flagSocialLogin: string;
    flagSocialLoginDesc: string;
    flagMagicLink: string;
    flagMagicLinkDesc: string;
    flagRequireAdminMfa: string;
    flagRequireAdminMfaDesc: string;
    flagMaintenance: string;
    flagMaintenanceDesc: string;
    publicSiteTitle: string;
    announcementLabel: string;
    headlinePtLabel: string;
    headlineEsLabel: string;
    headlineEnLabel: string;
    supportEmailLabel: string;
    saveAndRevalidateButton: string;
    savedAndRevalidatedFeedback: string;
    storageTitle: string;
    uploadAttachmentButton: string;
    storageEmpty: string;
    deleteFileButton: string;
  };
}

export const translations: Record<Locale, Translations> = {
  'pt-BR': {
    brand: {
      name: 'Kore Base',
      version: 'v2.2',
    },
    auth: {
      signInTitle: 'Acesse sua conta',
      registerTitle: 'Criar nova conta',
      forgotTitle: 'Recuperação de senha',
      resetTitle: 'Redefinir senha com token',
      emailLabel: 'Endereço de e-mail',
      emailPlaceholder: 'nome@empresa.com',
      passwordLabel: 'Senha',
      passwordPlaceholder: 'Digite sua senha',
      nameLabel: 'Nome completo',
      namePlaceholder: 'Ex: Rafael Costa',
      departmentLabel: 'Departamento',
      departmentPlaceholder: 'Ex: Engenharia',
      newPasswordLabel: 'Nova senha',
      resetTokenLabel: 'Token de recuperação',
      resetTokenPlaceholder: 'Cole o código recebido',
      signInButton: 'Entrar na plataforma',
      registerButton: 'Concluir cadastro',
      sendRecoveryButton: 'Enviar instruções por e-mail',
      confirmResetButton: 'Salvar nova senha',
      forgotPasswordLink: 'Esqueceu a senha?',
      createAccountLink: 'Criar conta',
      backToSignInLink: 'Voltar para o login',
      haveResetTokenLink: 'Já possui um token de recuperação?',
      quickAccessLabel: 'Acesso rápido de demonstração',
      quickAdminButton: 'Preencher Admin',
      quickClientButton: 'Preencher Cliente',
      recoverySentMessage: 'Token de recuperação gerado e despachado via serviço de e-mail.',
      resetSuccessMessage: 'Senha atualizada com sucesso. Faça login com sua nova credencial.',
      mfaTitle: 'Verificação em duas etapas (2FA)',
      mfaCodeLabel: 'Código do autenticador ou código de backup',
      mfaCodePlaceholder: '000000 ou XXXX-XXXX',
      mfaVerifyButton: 'Validar e entrar',
      mfaHint: 'Abra seu aplicativo autenticador (Google Authenticator, Authy, 1Password) e informe o código de 6 dígitos.',
      magicTitle: 'Acesso sem senha (Magic Link)',
      magicSendButton: 'Enviar link de acesso por e-mail',
      magicLinkOption: 'Entrar com Magic Link por e-mail',
      magicSentMessage: 'Link de acesso instantâneo enviado para o seu e-mail.',
      magicTokenLabel: 'Código do Magic Link',
      magicRedeemButton: 'Validar acesso',
      oauthContinueGoogle: 'Continuar com Google',
      oauthContinueGithub: 'Continuar com GitHub',
      oauthDivider: 'ou autentique-se com e-mail',
      maintenanceBanner: 'Modo manutenção ativo: apenas administradores podem acessar no momento.',
      registrationDisabledNotice: 'O auto-cadastro de novas contas está temporariamente desativado pelo administrador.',
      slides: [
        {
          title: 'Arquitetura Base PostgreSQL & Filas BullMQ',
          description: 'Camada de persistência relacional padronizada com suporte opcional a cache Redis e processamento assíncrono resiliente.',
          metricLabel: 'Latência média de consulta',
          metricValue: '1.8 ms',
        },
        {
          title: 'Segurança Blindada em Todas as Camadas',
          description: 'Assinatura JWT HS256, proteção de rotas por nível de acesso (RBAC), validação HMAC para webhooks e rate limiting adaptativo.',
          metricLabel: 'Validação criptográfica',
          metricValue: 'SHA-256 / Scrypt',
        },
        {
          title: 'Gateway Multi-LLM e Auditoria Completa',
          description: 'Integração nativa no servidor para Google Gemini, OpenRouter e Meta Llama com rastreabilidade integral de eventos.',
          metricLabel: 'Provedores integrados',
          metricValue: 'Gemini · OpenRouter · Llama',
        },
      ],
    },
    nav: {
      dashboard: 'Dashboard',
      workspace: 'Organizações & API',
      users: 'Usuários',
      settings: 'Configurações & Flags',
      profile: 'Perfil',
      signOut: 'Sair',
      roleAdmin: 'Administrador',
      roleClient: 'Cliente',
    },
    dashboard: {
      title: 'Dashboard de Métricas',
      range7d: '7 dias',
      range14d: '14 dias',
      range30d: '30 dias',
      metricUsers: 'Total de Usuários',
      metricLogins: 'Logins no Período',
      metricActions: 'Ações Executadas',
      metricActiveUsers: 'Usuários Ativos',
      chartUsersTitle: 'Crescimento de Usuários',
      chartLoginsTitle: 'Volume de Logins Diários',
      chartActionsTitle: 'Ações e Requisições Auditadas',
      logsTitle: 'Logs de Auditoria do Sistema',
      logsSearchPlaceholder: 'Filtrar por usuário, ação, rota ou IP...',
      logsFilterAll: 'Todas as categorias',
      logsColTimestamp: 'Data / Hora',
      logsColActor: 'Usuário',
      logsColAction: 'Ação',
      logsColCategory: 'Módulo',
      logsColResource: 'Recurso',
      logsColIp: 'Endereço IP',
      logsColLatency: 'Duração',
      logsColStatus: 'Status',
      logsEmpty: 'Nenhum registro de log encontrado para os filtros aplicados.',
      infraTitle: 'Infraestrutura, Filas, Segurança e LLMs',
      infraDatabase: 'Banco de Dados (PostgreSQL)',
      infraQueueCache: 'Filas & Cache (BullMQ / Redis)',
      infraSecurity: 'Políticas de Segurança & Rate Limit',
      infraLlmTitle: 'Gateway Multi-LLM (Gemini, OpenRouter, Llama)',
      infraMailTitle: 'Serviço de E-mail (Resend / SMTP)',
      enqueueJobButton: 'Enfileirar Job BullMQ',
      testLlmButton: 'Executar Prompt',
      testWebhookButton: 'Validar Webhook HMAC',
      llmPromptPlaceholder: 'Digite uma instrução para testar o provedor LLM selecionado...',
    },
    users: {
      title: 'Gerenciamento de Usuários',
      newUserButton: 'Novo usuário',
      searchPlaceholder: 'Buscar por nome, e-mail ou departamento...',
      filterAllRoles: 'Todos os níveis',
      colName: 'Nome',
      colEmail: 'E-mail',
      colRole: 'Nível (Role)',
      colDepartment: 'Departamento',
      colStatus: 'Status',
      colLastLogin: 'Último Login',
      colActions: 'Ações',
      statusActive: 'Ativo',
      statusSuspended: 'Suspenso',
      editButton: 'Editar',
      deleteButton: 'Excluir',
      modalCreateTitle: 'Adicionar Usuário',
      modalEditTitle: 'Editar Usuário',
      saveButton: 'Salvar alterações',
      cancelButton: 'Cancelar',
      emptyState: 'Nenhum usuário corresponde aos critérios de busca.',
    },
    profile: {
      title: 'Meu Perfil',
      personalDataTitle: 'Dados da Conta',
      securityPasswordTitle: 'Alterar Senha',
      sessionTokenTitle: 'Sessão e Credenciais de Segurança',
      saveProfileButton: 'Salvar perfil',
      updatePasswordButton: 'Atualizar senha',
      currentPasswordLabel: 'Senha atual',
      newPasswordLabel: 'Nova senha (mín. 10 caracteres, letras e números)',
      languageLabel: 'Idioma da interface',
      roleLabel: 'Nível de permissão',
      statusLabel: 'Status da conta',
      userIdLabel: 'Identificador único (UUID)',
      lastLoginLabel: 'Última autenticação',
      createdAtLabel: 'Data de criação',
      savedFeedback: 'Dados do perfil atualizados com sucesso.',
      passwordUpdatedFeedback: 'Senha alterada com sucesso.',
      mfaSectionTitle: 'Autenticação de Dois Fatores (TOTP 2FA)',
      mfaEnabledBadge: '2FA Ativo',
      mfaDisabledBadge: '2FA Inativo',
      mfaAdminRequiredWarning: 'A política de segurança atual exige que administradores ativem o 2FA.',
      mfaStartSetupButton: 'Configurar 2FA com QR Code',
      mfaManualKeyLabel: 'Chave secreta Base32 (entrada manual)',
      mfaConfirmCodeLabel: 'Código de 6 dígitos do aplicativo',
      mfaEnableButton: 'Confirmar e ativar 2FA',
      mfaDisableButton: 'Desativar 2FA',
      mfaBackupCodesTitle: 'Códigos de recuperação de uso único',
      mfaBackupCodesWarning: 'Guarde estes 8 códigos em local seguro. Cada código só pode ser usado uma vez.',
      emailVerificationTitle: 'Verificação de Endereço de E-mail',
      emailVerifiedBadge: 'E-mail Verificado',
      emailPendingBadge: 'Verificação Pendente',
      sendVerificationButton: 'Enviar código de verificação',
      verifyCodePlaceholder: 'Cole o token ev_...',
      confirmVerifyButton: 'Confirmar e-mail',
      avatarSectionTitle: 'Foto de Perfil & Object Storage (S3 / R2 / Local)',
      uploadAvatarButton: 'Enviar foto (PNG, JPG, WEBP)',
      removeAvatarButton: 'Remover foto',
      avatarFormatHint: 'Validação binária de magic bytes ativa. Limite máximo: 5 MB.',
      sessionsTitle: 'Sessões Ativas por Dispositivo & Refresh Rotativo',
      currentDeviceBadge: 'Sessão Atual',
      revokeSessionButton: 'Encerrar',
      revokeOtherSessionsButton: 'Encerrar outros dispositivos',
      sessionsEmpty: 'Nenhuma sessão ativa registrada.',
    },
    workspace: {
      title: 'Organizações Multi-Tenant & Chaves de API',
      orgsTitle: 'Minhas Organizações / Lojas',
      newOrgNameLabel: 'Nome da nova organização ou loja',
      newOrgPlanLabel: 'Plano',
      createOrgButton: 'Criar organização',
      membersTitle: 'Membros e Convites da Equipe',
      inviteEmailLabel: 'E-mail do convidado',
      inviteRoleLabel: 'Papel no workspace',
      sendInviteButton: 'Convidar membro',
      pendingInvitesTitle: 'Aceitar Convite de Organização',
      inviteTokenPlaceholder: 'Cole o código oi_...',
      acceptInviteButton: 'Aceitar convite',
      apiKeysTitle: 'API Keys com Escopo (kb_live_...)',
      newKeyNameLabel: 'Identificação da chave (ex: n8n / ERP / CLI)',
      newKeyScopesLabel: 'Permissões de escopo',
      createKeyButton: 'Gerar API Key',
      rawKeyWarning: 'Copie esta chave agora. Por segurança (armazenamento em hash SHA-256), ela nunca será exibida novamente.',
      revokeKeyButton: 'Revogar',
      apiKeysEmpty: 'Nenhuma chave de API emitida.',
    },
    settings: {
      title: 'Feature Flags, Vitrine Pública e Object Storage',
      flagsTitle: 'Feature Flags em Tempo Real',
      flagRegistration: 'Permitir auto-cadastro público',
      flagRegistrationDesc: 'Habilita a criação de novas contas de cliente na tela de login.',
      flagSocialLogin: 'Login Social OAuth 2.0 (Google e GitHub)',
      flagSocialLoginDesc: 'Exibe os provedores OAuth com PKCE na tela de autenticação.',
      flagMagicLink: 'Login sem senha (Magic Link)',
      flagMagicLinkDesc: 'Permite autenticação por link/código único enviado via Resend ou SMTP.',
      flagRequireAdminMfa: 'Exigir 2FA para Administradores',
      flagRequireAdminMfaDesc: 'Sinaliza obrigatoriedade de TOTP 2FA para contas com papel administrativo.',
      flagMaintenance: 'Modo de Manutenção',
      flagMaintenanceDesc: 'Exibe aviso público na vitrine e restringe novos logins apenas a administradores.',
      publicSiteTitle: 'Configurações Dinâmicas da Vitrine Pública (apps/web)',
      announcementLabel: 'Faixa de aviso global no topo do site (opcional)',
      headlinePtLabel: 'Título principal customizado (PT-BR)',
      headlineEsLabel: 'Título principal customizado (ES)',
      headlineEnLabel: 'Título principal customizado (EN)',
      supportEmailLabel: 'E-mail público de suporte',
      saveAndRevalidateButton: 'Salvar e Revalidar Cache da Vitrine (HMAC)',
      savedAndRevalidatedFeedback: 'Configurações salvas e cache ISR do site público revalidado.',
      storageTitle: 'Arquivos no Object Storage (S3 / Cloudflare R2 / Local)',
      uploadAttachmentButton: 'Enviar arquivo validado (PNG, JPG, WEBP, PDF, CSV)',
      storageEmpty: 'Nenhum arquivo armazenado até o momento.',
      deleteFileButton: 'Excluir',
    },
  },
  es: {
    brand: {
      name: 'Kore Base',
      version: 'v2.2',
    },
    auth: {
      signInTitle: 'Acceda a su cuenta',
      registerTitle: 'Crear nueva cuenta',
      forgotTitle: 'Recuperación de contraseña',
      resetTitle: 'Restablecer contraseña con token',
      emailLabel: 'Correo electrónico',
      emailPlaceholder: 'nombre@empresa.com',
      passwordLabel: 'Contraseña',
      passwordPlaceholder: 'Ingrese su contraseña',
      nameLabel: 'Nombre completo',
      namePlaceholder: 'Ej: Carlos Méndez',
      departmentLabel: 'Departamento',
      departmentPlaceholder: 'Ej: Ingeniería',
      newPasswordLabel: 'Nueva contraseña',
      resetTokenLabel: 'Token de recuperación',
      resetTokenPlaceholder: 'Pegue el código recibido',
      signInButton: 'Iniciar sesión',
      registerButton: 'Completar registro',
      sendRecoveryButton: 'Enviar instrucciones por correo',
      confirmResetButton: 'Guardar nueva contraseña',
      forgotPasswordLink: '¿Olvidó su contraseña?',
      createAccountLink: 'Crear cuenta',
      backToSignInLink: 'Volver al inicio de sesión',
      haveResetTokenLink: '¿Ya tiene un token de recuperación?',
      quickAccessLabel: 'Acceso rápido de demostración',
      quickAdminButton: 'Autocompletar Admin',
      quickClientButton: 'Autocompletar Cliente',
      recoverySentMessage: 'Token de recuperación generado y enviado por el servicio de correo.',
      resetSuccessMessage: 'Contraseña actualizada correctamente. Inicie sesión con su nueva credencial.',
      mfaTitle: 'Verificación en dos pasos (2FA)',
      mfaCodeLabel: 'Código del autenticador o código de respaldo',
      mfaCodePlaceholder: '000000 o XXXX-XXXX',
      mfaVerifyButton: 'Verificar e ingresar',
      mfaHint: 'Abra su aplicación autenticadora (Google Authenticator, Authy, 1Password) e ingrese el código de 6 dígitos.',
      magicTitle: 'Acceso sin contraseña (Magic Link)',
      magicSendButton: 'Enviar enlace de acceso por correo',
      magicLinkOption: 'Ingresar con Magic Link por correo',
      magicSentMessage: 'Enlace de acceso instantáneo enviado a su correo electrónico.',
      magicTokenLabel: 'Código de Magic Link',
      magicRedeemButton: 'Validar acceso',
      oauthContinueGoogle: 'Continuar con Google',
      oauthContinueGithub: 'Continuar con GitHub',
      oauthDivider: 'o inicie sesión con correo',
      maintenanceBanner: 'Modo mantenimiento activo: solo los administradores pueden ingresar.',
      registrationDisabledNotice: 'El registro público de nuevas cuentas está desactivado temporalmente.',
      slides: [
        {
          title: 'Arquitectura Base PostgreSQL y Colas BullMQ',
          description: 'Capa de persistencia relacional estandarizada con soporte opcional para caché Redis y procesamiento asíncrono.',
          metricLabel: 'Latencia media de consulta',
          metricValue: '1.8 ms',
        },
        {
          title: 'Seguridad Blindada en Todas las Capas',
          description: 'Firma JWT HS256, control de acceso basado en roles (RBAC), validación HMAC para webhooks y rate limiting adaptativo.',
          metricLabel: 'Validación criptográfica',
          metricValue: 'SHA-256 / Scrypt',
        },
        {
          title: 'Gateway Multi-LLM y Auditoría Completa',
          description: 'Integración nativa en servidor para Google Gemini, OpenRouter y Meta Llama con trazabilidad total de eventos.',
          metricLabel: 'Proveedores integrados',
          metricValue: 'Gemini · OpenRouter · Llama',
        },
      ],
    },
    nav: {
      dashboard: 'Dashboard',
      workspace: 'Organizaciones & API',
      users: 'Usuarios',
      settings: 'Configuración & Flags',
      profile: 'Perfil',
      signOut: 'Salir',
      roleAdmin: 'Administrador',
      roleClient: 'Cliente',
    },
    dashboard: {
      title: 'Dashboard de Métricas',
      range7d: '7 días',
      range14d: '14 días',
      range30d: '30 días',
      metricUsers: 'Total de Usuarios',
      metricLogins: 'Inicios de Sesión',
      metricActions: 'Acciones Ejecutadas',
      metricActiveUsers: 'Usuarios Activos',
      chartUsersTitle: 'Crecimiento de Usuarios',
      chartLoginsTitle: 'Volumen de Inicios de Sesión Diarios',
      chartActionsTitle: 'Acciones y Solicitudes Auditadas',
      logsTitle: 'Registros de Auditoría del Sistema',
      logsSearchPlaceholder: 'Filtrar por usuario, acción, ruta o IP...',
      logsFilterAll: 'Todas las categorías',
      logsColTimestamp: 'Fecha / Hora',
      logsColActor: 'Usuario',
      logsColAction: 'Acción',
      logsColCategory: 'Módulo',
      logsColResource: 'Recurso',
      logsColIp: 'Dirección IP',
      logsColLatency: 'Duración',
      logsColStatus: 'Estado',
      logsEmpty: 'No se encontraron registros para los filtros seleccionados.',
      infraTitle: 'Infraestructura, Colas, Seguridad y LLMs',
      infraDatabase: 'Base de Datos (PostgreSQL)',
      infraQueueCache: 'Colas y Caché (BullMQ / Redis)',
      infraSecurity: 'Políticas de Seguridad y Rate Limit',
      infraLlmTitle: 'Gateway Multi-LLM (Gemini, OpenRouter, Llama)',
      infraMailTitle: 'Servicio de Correo (Resend / SMTP)',
      enqueueJobButton: 'Encolar Trabajo BullMQ',
      testLlmButton: 'Ejecutar Prompt',
      testWebhookButton: 'Validar Webhook HMAC',
      llmPromptPlaceholder: 'Escriba una instrucción para probar el proveedor LLM seleccionado...',
    },
    users: {
      title: 'Gestión de Usuarios',
      newUserButton: 'Nuevo usuario',
      searchPlaceholder: 'Buscar por nombre, correo o departamento...',
      filterAllRoles: 'Todos los roles',
      colName: 'Nombre',
      colEmail: 'Correo',
      colRole: 'Rol',
      colDepartment: 'Departamento',
      colStatus: 'Estado',
      colLastLogin: 'Último Acceso',
      colActions: 'Acciones',
      statusActive: 'Activo',
      statusSuspended: 'Suspendido',
      editButton: 'Editar',
      deleteButton: 'Eliminar',
      modalCreateTitle: 'Añadir Usuario',
      modalEditTitle: 'Editar Usuario',
      saveButton: 'Guardar cambios',
      cancelButton: 'Cancelar',
      emptyState: 'Ningún usuario coincide con los criterios de búsqueda.',
    },
    profile: {
      title: 'Mi Perfil',
      personalDataTitle: 'Datos de la Cuenta',
      securityPasswordTitle: 'Cambiar Contraseña',
      sessionTokenTitle: 'Sesión y Credenciales de Seguridad',
      saveProfileButton: 'Guardar perfil',
      updatePasswordButton: 'Actualizar contraseña',
      currentPasswordLabel: 'Contraseña actual',
      newPasswordLabel: 'Nueva contraseña (mín. 10 caracteres, letras y números)',
      languageLabel: 'Idioma de la interfaz',
      roleLabel: 'Nivel de permiso',
      statusLabel: 'Estado de la cuenta',
      userIdLabel: 'Identificador único (UUID)',
      lastLoginLabel: 'Última autenticación',
      createdAtLabel: 'Fecha de creación',
      savedFeedback: 'Datos del perfil actualizados correctamente.',
      passwordUpdatedFeedback: 'Contraseña actualizada correctamente.',
      mfaSectionTitle: 'Autenticación de Dos Factores (TOTP 2FA)',
      mfaEnabledBadge: '2FA Activo',
      mfaDisabledBadge: '2FA Inactivo',
      mfaAdminRequiredWarning: 'La política de seguridad actual exige que los administradores activen 2FA.',
      mfaStartSetupButton: 'Configurar 2FA con código QR',
      mfaManualKeyLabel: 'Clave secreta Base32 (ingreso manual)',
      mfaConfirmCodeLabel: 'Código de 6 dígitos de la aplicación',
      mfaEnableButton: 'Confirmar y activar 2FA',
      mfaDisableButton: 'Desactivar 2FA',
      mfaBackupCodesTitle: 'Códigos de respaldo de un solo uso',
      mfaBackupCodesWarning: 'Guarde estos 8 códigos en un lugar seguro. Cada código solo puede utilizarse una vez.',
      emailVerificationTitle: 'Verificación de Correo Electrónico',
      emailVerifiedBadge: 'Correo Verificado',
      emailPendingBadge: 'Verificación Pendiente',
      sendVerificationButton: 'Enviar código de verificación',
      verifyCodePlaceholder: 'Pegue el token ev_...',
      confirmVerifyButton: 'Confirmar correo',
      avatarSectionTitle: 'Foto de Perfil & Object Storage (S3 / R2 / Local)',
      uploadAvatarButton: 'Subir foto (PNG, JPG, WEBP)',
      removeAvatarButton: 'Eliminar foto',
      avatarFormatHint: 'Validación binaria de magic bytes activa. Tamaño máximo: 5 MB.',
      sessionsTitle: 'Sesiones Activas por Dispositivo & Refresh Rotativo',
      currentDeviceBadge: 'Sesión Actual',
      revokeSessionButton: 'Cerrar',
      revokeOtherSessionsButton: 'Cerrar otros dispositivos',
      sessionsEmpty: 'No hay sesiones activas registradas.',
    },
    workspace: {
      title: 'Organizaciones Multi-Tenant & Claves de API',
      orgsTitle: 'Mis Organizaciones / Tiendas',
      newOrgNameLabel: 'Nombre de la nueva organización o tienda',
      newOrgPlanLabel: 'Plan',
      createOrgButton: 'Crear organización',
      membersTitle: 'Miembros e Invitaciones del Equipo',
      inviteEmailLabel: 'Correo del invitado',
      inviteRoleLabel: 'Rol en el workspace',
      sendInviteButton: 'Invitar miembro',
      pendingInvitesTitle: 'Aceptar Invitación de Organización',
      inviteTokenPlaceholder: 'Pegue el código oi_...',
      acceptInviteButton: 'Aceptar invitación',
      apiKeysTitle: 'API Keys con Alcance (kb_live_...)',
      newKeyNameLabel: 'Nombre de la clave (ej: n8n / ERP / CLI)',
      newKeyScopesLabel: 'Permisos de alcance',
      createKeyButton: 'Generar API Key',
      rawKeyWarning: 'Copie esta clave ahora. Solo se almacena su hash SHA-256 y no volverá a mostrarse.',
      revokeKeyButton: 'Revocar',
      apiKeysEmpty: 'No se han emitido claves de API.',
    },
    settings: {
      title: 'Feature Flags, Sitio Público y Object Storage',
      flagsTitle: 'Feature Flags en Tiempo Real',
      flagRegistration: 'Permitir registro público',
      flagRegistrationDesc: 'Habilita la creación de nuevas cuentas de cliente en la pantalla de acceso.',
      flagSocialLogin: 'Login Social OAuth 2.0 (Google y GitHub)',
      flagSocialLoginDesc: 'Muestra proveedores OAuth con PKCE en la pantalla de autenticación.',
      flagMagicLink: 'Acceso sin contraseña (Magic Link)',
      flagMagicLinkDesc: 'Permite autenticación mediante enlace/código único enviado por Resend o SMTP.',
      flagRequireAdminMfa: 'Exigir 2FA para Administradores',
      flagRequireAdminMfaDesc: 'Indica obligatoriedad de TOTP 2FA para cuentas con rol administrativo.',
      flagMaintenance: 'Modo Mantenimiento',
      flagMaintenanceDesc: 'Muestra aviso en el sitio público y restringe el acceso a administradores.',
      publicSiteTitle: 'Configuración Dinámica del Sitio Público (apps/web)',
      announcementLabel: 'Barra superior de anuncio global (opcional)',
      headlinePtLabel: 'Titular principal personalizado (PT-BR)',
      headlineEsLabel: 'Titular principal personalizado (ES)',
      headlineEnLabel: 'Titular principal personalizado (EN)',
      supportEmailLabel: 'Correo público de soporte',
      saveAndRevalidateButton: 'Guardar y Revalidar Caché del Sitio (HMAC)',
      savedAndRevalidatedFeedback: 'Configuración guardada y caché ISR revalidada.',
      storageTitle: 'Archivos en Object Storage (S3 / Cloudflare R2 / Local)',
      uploadAttachmentButton: 'Subir archivo validado (PNG, JPG, WEBP, PDF, CSV)',
      storageEmpty: 'No hay archivos almacenados todavía.',
      deleteFileButton: 'Eliminar',
    },
  },
  en: {
    brand: {
      name: 'Kore Base',
      version: 'v2.2',
    },
    auth: {
      signInTitle: 'Sign in to your account',
      registerTitle: 'Create a new account',
      forgotTitle: 'Password recovery',
      resetTitle: 'Reset password with token',
      emailLabel: 'Email address',
      emailPlaceholder: 'name@company.com',
      passwordLabel: 'Password',
      passwordPlaceholder: 'Enter your password',
      nameLabel: 'Full name',
      namePlaceholder: 'e.g. Alex Morgan',
      departmentLabel: 'Department',
      departmentPlaceholder: 'e.g. Engineering',
      newPasswordLabel: 'New password',
      resetTokenLabel: 'Recovery token',
      resetTokenPlaceholder: 'Paste your recovery token',
      signInButton: 'Sign in to platform',
      registerButton: 'Complete registration',
      sendRecoveryButton: 'Send recovery instructions',
      confirmResetButton: 'Save new password',
      forgotPasswordLink: 'Forgot password?',
      createAccountLink: 'Create account',
      backToSignInLink: 'Back to sign in',
      haveResetTokenLink: 'Already have a recovery token?',
      quickAccessLabel: 'Quick demo credentials',
      quickAdminButton: 'Fill Admin',
      quickClientButton: 'Fill Client',
      recoverySentMessage: 'Recovery token generated and dispatched via mail service.',
      resetSuccessMessage: 'Password updated successfully. Sign in with your new credentials.',
      mfaTitle: 'Two-factor verification (2FA)',
      mfaCodeLabel: 'Authenticator code or backup code',
      mfaCodePlaceholder: '000000 or XXXX-XXXX',
      mfaVerifyButton: 'Verify and sign in',
      mfaHint: 'Open your authenticator app (Google Authenticator, Authy, 1Password) and enter the 6-digit code.',
      magicTitle: 'Passwordless sign-in (Magic Link)',
      magicSendButton: 'Send sign-in link via email',
      magicLinkOption: 'Sign in with email Magic Link',
      magicSentMessage: 'One-time sign-in link dispatched to your email address.',
      magicTokenLabel: 'Magic Link token',
      magicRedeemButton: 'Verify sign-in',
      oauthContinueGoogle: 'Continue with Google',
      oauthContinueGithub: 'Continue with GitHub',
      oauthDivider: 'or sign in with email',
      maintenanceBanner: 'Maintenance mode active: sign-in is currently restricted to administrators.',
      registrationDisabledNotice: 'Public self-registration is currently disabled by an administrator.',
      slides: [
        {
          title: 'PostgreSQL Core & BullMQ Queue Architecture',
          description: 'Standardized relational persistence layer with optional Redis caching and resilient background job processing.',
          metricLabel: 'Average query latency',
          metricValue: '1.8 ms',
        },
        {
          title: 'Hardened Multi-Layer Security',
          description: 'HS256 JWT signing, strict Role-Based Access Control (RBAC), HMAC webhook verification, and adaptive rate limiting.',
          metricLabel: 'Cryptographic validation',
          metricValue: 'SHA-256 / Scrypt',
        },
        {
          title: 'Multi-LLM Gateway & Full Audit Trail',
          description: 'Server-side native integration for Google Gemini, OpenRouter, and Meta Llama with end-to-end event logging.',
          metricLabel: 'Integrated providers',
          metricValue: 'Gemini · OpenRouter · Llama',
        },
      ],
    },
    nav: {
      dashboard: 'Dashboard',
      workspace: 'Organizations & API',
      users: 'Users',
      settings: 'Settings & Flags',
      profile: 'Profile',
      signOut: 'Sign out',
      roleAdmin: 'Administrator',
      roleClient: 'Client',
    },
    dashboard: {
      title: 'Metrics Dashboard',
      range7d: '7 days',
      range14d: '14 days',
      range30d: '30 days',
      metricUsers: 'Total Users',
      metricLogins: 'Period Logins',
      metricActions: 'Executed Actions',
      metricActiveUsers: 'Active Users',
      chartUsersTitle: 'User Growth',
      chartLoginsTitle: 'Daily Login Volume',
      chartActionsTitle: 'Audited Actions & Requests',
      logsTitle: 'System Audit Logs',
      logsSearchPlaceholder: 'Filter by user, action, route, or IP...',
      logsFilterAll: 'All categories',
      logsColTimestamp: 'Timestamp',
      logsColActor: 'Actor',
      logsColAction: 'Action',
      logsColCategory: 'Module',
      logsColResource: 'Resource',
      logsColIp: 'IP Address',
      logsColLatency: 'Duration',
      logsColStatus: 'Status',
      logsEmpty: 'No log entries match the applied filters.',
      infraTitle: 'Infrastructure, Queues, Security & LLMs',
      infraDatabase: 'Database (PostgreSQL)',
      infraQueueCache: 'Queues & Cache (BullMQ / Redis)',
      infraSecurity: 'Security Policies & Rate Limit',
      infraLlmTitle: 'Multi-LLM Gateway (Gemini, OpenRouter, Llama)',
      infraMailTitle: 'Mail Service (Resend / SMTP)',
      enqueueJobButton: 'Enqueue BullMQ Job',
      testLlmButton: 'Run Prompt',
      testWebhookButton: 'Verify HMAC Webhook',
      llmPromptPlaceholder: 'Enter a prompt to test the selected LLM provider...',
    },
    users: {
      title: 'User Management',
      newUserButton: 'New user',
      searchPlaceholder: 'Search by name, email, or department...',
      filterAllRoles: 'All roles',
      colName: 'Name',
      colEmail: 'Email',
      colRole: 'Role',
      colDepartment: 'Department',
      colStatus: 'Status',
      colLastLogin: 'Last Login',
      colActions: 'Actions',
      statusActive: 'Active',
      statusSuspended: 'Suspended',
      editButton: 'Edit',
      deleteButton: 'Delete',
      modalCreateTitle: 'Add User',
      modalEditTitle: 'Edit User',
      saveButton: 'Save changes',
      cancelButton: 'Cancel',
      emptyState: 'No users match the current search criteria.',
    },
    profile: {
      title: 'My Profile',
      personalDataTitle: 'Account Details',
      securityPasswordTitle: 'Change Password',
      sessionTokenTitle: 'Session & Security Credentials',
      saveProfileButton: 'Save profile',
      updatePasswordButton: 'Update password',
      currentPasswordLabel: 'Current password',
      newPasswordLabel: 'New password (min. 10 chars, letters and numbers)',
      languageLabel: 'Interface language',
      roleLabel: 'Permission level',
      statusLabel: 'Account status',
      userIdLabel: 'Unique identifier (UUID)',
      lastLoginLabel: 'Last authentication',
      createdAtLabel: 'Created at',
      savedFeedback: 'Profile details updated successfully.',
      passwordUpdatedFeedback: 'Password updated successfully.',
      mfaSectionTitle: 'Two-Factor Authentication (TOTP 2FA)',
      mfaEnabledBadge: '2FA Enabled',
      mfaDisabledBadge: '2FA Disabled',
      mfaAdminRequiredWarning: 'Current security policy requires administrators to enable 2FA.',
      mfaStartSetupButton: 'Set up 2FA with QR Code',
      mfaManualKeyLabel: 'Base32 secret key (manual entry)',
      mfaConfirmCodeLabel: '6-digit code from authenticator app',
      mfaEnableButton: 'Confirm and enable 2FA',
      mfaDisableButton: 'Disable 2FA',
      mfaBackupCodesTitle: 'Single-use recovery backup codes',
      mfaBackupCodesWarning: 'Store these 8 codes safely. Each backup code can only be used once.',
      emailVerificationTitle: 'Email Address Verification',
      emailVerifiedBadge: 'Email Verified',
      emailPendingBadge: 'Verification Pending',
      sendVerificationButton: 'Send verification code',
      verifyCodePlaceholder: 'Paste token ev_...',
      confirmVerifyButton: 'Verify email',
      avatarSectionTitle: 'Profile Avatar & Object Storage (S3 / R2 / Local)',
      uploadAvatarButton: 'Upload photo (PNG, JPG, WEBP)',
      removeAvatarButton: 'Remove photo',
      avatarFormatHint: 'Binary magic-byte inspection active. Max size: 5 MB.',
      sessionsTitle: 'Active Device Sessions & Rotating Refresh',
      currentDeviceBadge: 'Current Session',
      revokeSessionButton: 'Revoke',
      revokeOtherSessionsButton: 'Sign out other devices',
      sessionsEmpty: 'No active device sessions.',
    },
    workspace: {
      title: 'Multi-Tenant Organizations & Scoped API Keys',
      orgsTitle: 'My Organizations / Stores',
      newOrgNameLabel: 'New organization or store name',
      newOrgPlanLabel: 'Plan',
      createOrgButton: 'Create organization',
      membersTitle: 'Team Members & Invitations',
      inviteEmailLabel: 'Invitee email address',
      inviteRoleLabel: 'Workspace role',
      sendInviteButton: 'Send invite',
      pendingInvitesTitle: 'Redeem Organization Invite',
      inviteTokenPlaceholder: 'Paste token oi_...',
      acceptInviteButton: 'Accept invite',
      apiKeysTitle: 'Scoped API Keys (kb_live_...)',
      newKeyNameLabel: 'Key label (e.g. n8n / ERP / CLI)',
      newKeyScopesLabel: 'Permitted scopes',
      createKeyButton: 'Generate API Key',
      rawKeyWarning: 'Copy this secret key now. Only its SHA-256 hash is stored and it will not be shown again.',
      revokeKeyButton: 'Revoke',
      apiKeysEmpty: 'No API keys issued yet.',
    },
    settings: {
      title: 'Feature Flags, Public Site & Object Storage',
      flagsTitle: 'Real-Time Feature Flags',
      flagRegistration: 'Allow public self-registration',
      flagRegistrationDesc: 'Enables new client account creation from the sign-in screen.',
      flagSocialLogin: 'OAuth 2.0 Social Login (Google & GitHub)',
      flagSocialLoginDesc: 'Enables PKCE social sign-in providers on the authentication screen.',
      flagMagicLink: 'Passwordless Sign-In (Magic Link)',
      flagMagicLinkDesc: 'Enables one-time email sign-in links dispatched via Resend or SMTP.',
      flagRequireAdminMfa: 'Require 2FA for Administrators',
      flagRequireAdminMfaDesc: 'Enforces TOTP 2FA policy notice for administrator accounts.',
      flagMaintenance: 'Maintenance Mode',
      flagMaintenanceDesc: 'Displays a maintenance banner on the public site and restricts login to administrators.',
      publicSiteTitle: 'Dynamic Public Web Settings (apps/web)',
      announcementLabel: 'Global top announcement banner (optional)',
      headlinePtLabel: 'Custom hero headline (PT-BR)',
      headlineEsLabel: 'Custom hero headline (ES)',
      headlineEnLabel: 'Custom hero headline (EN)',
      supportEmailLabel: 'Public support email',
      saveAndRevalidateButton: 'Save & Revalidate Public Cache (HMAC)',
      savedAndRevalidatedFeedback: 'Settings saved and public site ISR cache revalidated.',
      storageTitle: 'Object Storage Files (S3 / Cloudflare R2 / Local)',
      uploadAttachmentButton: 'Upload validated file (PNG, JPG, WEBP, PDF, CSV)',
      storageEmpty: 'No files stored yet.',
      deleteFileButton: 'Delete',
    },
  },
};
