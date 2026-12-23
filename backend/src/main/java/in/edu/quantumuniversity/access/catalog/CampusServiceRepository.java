package in.edu.quantumuniversity.access.catalog;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CampusServiceRepository extends JpaRepository<CampusService, UUID> {
    Optional<CampusService> findByCode(String code);

    boolean existsByCode(String code);

    List<CampusService> findAllByOrderByNameAsc();
}
