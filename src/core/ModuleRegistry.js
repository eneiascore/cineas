/**
 * Catálogo central de especializações do motor (Princípio Aberto/Fechado).
 * Permite registrar e instanciar novos módulos criativos sem alterar o núcleo.
 */
export class ModuleRegistry {
  constructor() {
    this.factories = new Map();
    this.instances = new Map();
  }

  /**
   * Registra uma classe ou factory `(context) => moduleInstance` sob um identificador único.
   */
  register(name, ModuleClassOrFactory) {
    if (!name || typeof ModuleClassOrFactory !== 'function') {
      throw new Error(`[ModuleRegistry] Registro inválido para o módulo "${name}".`);
    }
    this.factories.set(name, ModuleClassOrFactory);
    return this;
  }

  has(name) {
    return this.factories.has(name);
  }

  list() {
    return Array.from(this.factories.keys());
  }

  /**
   * Retorna (ou instancia sob demanda) o módulo registrado recebendo o contexto compartilhado do Core.
   */
  resolve(name, context) {
    if (!this.factories.has(name)) {
      throw new Error(
        `[ModuleRegistry] Especialização "${name}" não registrada. Disponíveis: ${this.list().join(', ')}`
      );
    }

    if (this.instances.has(name)) {
      return this.instances.get(name);
    }

    const entry = this.factories.get(name);
    const isClass = /^class\s/.test(Function.prototype.toString.call(entry));
    const instance = isClass ? new entry(context) : entry(context);
    this.instances.set(name, instance);
    return instance;
  }

  resetInstances() {
    for (const instance of this.instances.values()) {
      instance?.dispose?.();
    }
    this.instances.clear();
  }
}
