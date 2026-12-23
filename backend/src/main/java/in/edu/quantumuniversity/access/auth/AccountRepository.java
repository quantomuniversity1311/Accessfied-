package in.edu.quantumuniversity.access.auth;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface AccountRepository extends JpaRepository<Account, UUID> {
    Optional<Account> findByLoginId(String loginId);

    boolean existsByLoginId(String loginId);

    boolean existsByRole(Role role);

    @Query("select count(a) from Account a where a.role = :role and a.status = :status")
    long countByRoleAndStatus(Role role, AccountStatus status);
}
